import { and, desc, eq, inArray, like, lt, sql } from 'drizzle-orm';
import type { ExpoSQLiteDatabase } from 'drizzle-orm/expo-sqlite';
import { randomUUID } from 'expo-crypto';
import { customerCredits, customers, debtPayments, invoiceItems, invoices, productAddons, productionBatches, products } from '../db/schema';
import { calculatePaymentStatus } from '../domain/payment-status';
import { CustomerCreditRepository } from './customer-credit.repository';
import { InventoryRepository } from './inventory.repository';
import { SavingsRepository } from './savings.repository';
import { enqueueSync } from './sync-queue.helper';

type NewInvoiceItem = {
  productId: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  unitCost?: number;
};

type NewInvoice = {
  customerId?: string;
  paymentStatus?: 'pago' | 'caderneta';

  initialPaidAmount?: number;
  items: NewInvoiceItem[];
  /** Crédito do cliente usado para pagar (parte ou tudo). Exige customerId. */
  creditUsed?: number;
  /** Troco que o cliente deixou guardado (vira crédito). Exige customerId. */
  changeToCredit?: number;
  /** Valor entregue pelo cliente (para registar o troco). */
  cashGiven?: number;
};

export type InvoiceListFilter = 'todas' | 'pago' | 'caderneta' | 'parcial' | 'anulada';

type Db = ExpoSQLiteDatabase<any>;

const OPEN_DEBT = sql`${invoices.paymentStatus} != 'pago' AND ${invoices.status} = 'emitida'`;

export class InvoiceRepository {
  private inventory: InventoryRepository;
  private savings: SavingsRepository;
  private credits: CustomerCreditRepository;

  constructor(private db: Db) {
    this.inventory = new InventoryRepository(db);
    this.savings = new SavingsRepository(db);
    this.credits = new CustomerCreditRepository(db);
  }

  async create(data: NewInvoice) {
    if (data.items.length === 0) throw new Error('A fatura precisa de pelo menos um produto.');
    const creditUsed = Math.max(0, data.creditUsed ?? 0);
    const changeToCredit = Math.max(0, data.changeToCredit ?? 0);
    if ((creditUsed > 0 || changeToCredit > 0) && !data.customerId) {
      throw new Error('Para usar ou guardar crédito é preciso escolher um cliente.');
    }

    const invoiceId = await this.db.transaction(async (tx) => {
      const executor = tx as unknown as Db;
      const number = await this.getNextNumber(executor);
      const invoiceId = randomUUID();

      const productIds = [...new Set(data.items.map((i) => i.productId))];
      const productRows = await executor
        .select({ id: products.id, name: products.name, costPrice: products.costPrice, kind: products.kind, trackStock: products.trackStock, howMade: products.howMade })
        .from(products)
        .where(inArray(products.id, productIds));
      const byId = new Map(productRows.map((p) => [p.id, p]));

      // Complementos (muamba, sal) nunca se vendem sozinhos.
      if (data.items.every((i) => byId.get(i.productId)?.kind === 'complemento')) {
        throw new Error('Um complemento só pode ser vendido junto com o produto principal.');
      }

      // Produtos por leva só se vendem com uma leva aberta (é ela que guarda o custo e o lucro).
      const levaProducts = productRows.filter((p) => p.kind === 'venda' && p.howMade === 'faco_nao_sei' && p.trackStock === false);
      if (levaProducts.length > 0) {
        const open = await executor
          .select({ productId: productionBatches.productId })
          .from(productionBatches)
          .where(and(inArray(productionBatches.productId, levaProducts.map((p) => p.id)), eq(productionBatches.status, 'aberta')));
        const openIds = new Set(open.map((o) => o.productId));
        const missing = levaProducts.find((p) => !openIds.has(p.id));
        if (missing) throw new Error(`Abre uma leva de "${missing.name}" antes de a vender.`);
      }

      const itemsWithCost = data.items.map((item) => ({
        ...item,
        unitCost: item.unitCost ?? byId.get(item.productId)?.costPrice ?? 0,
      }));

      // Complemento gratuito = custo de venda do produto principal: o custo dele passa para a linha
      // do principal (o lucro do produto/leva já o inclui) e a linha do complemento fica sem custo.
      const freeAddons = itemsWithCost.filter((i) => byId.get(i.productId)?.kind === 'complemento' && i.unitPrice === 0);
      if (freeAddons.length > 0) {
        const mainIds = itemsWithCost.filter((i) => byId.get(i.productId)?.kind !== 'complemento').map((i) => i.productId);
        const links = mainIds.length
          ? await executor
              .select({ productId: productAddons.productId, addonId: productAddons.addonId })
              .from(productAddons)
              .where(and(inArray(productAddons.productId, mainIds), inArray(productAddons.addonId, freeAddons.map((f) => f.productId))))
          : [];
        for (const f of freeAddons) {
          const link = links.find((l) => l.addonId === f.productId);
          const main = link && itemsWithCost.find((i) => i.productId === link.productId);
          if (!main || !(main.quantity > 0)) continue;
          main.unitCost = (main.unitCost ?? 0) + (f.quantity * (f.unitCost ?? 0)) / main.quantity;
          f.unitCost = 0;
        }
      }

      const total = itemsWithCost.reduce((sum, i) => sum + i.quantity * i.unitPrice, 0);
      const totalCost = itemsWithCost.reduce((sum, i) => sum + i.quantity * (i.unitCost ?? 0), 0);

      if (creditUsed > total + 1e-9) throw new Error('O crédito usado é maior que o total da fatura.');

      let requestedStatus = data.paymentStatus ?? 'pago';
      let initialPaid = data.initialPaidAmount ?? 0;
      // Entregou menos do que falta pagar (depois do crédito): o resto fica em dívida na caderneta.
      const dueAfterCredit = total - creditUsed;
      const given = Math.max(0, data.cashGiven ?? 0);
      if (requestedStatus === 'pago' && given > 0 && given + 1e-9 < dueAfterCredit) {
        if (!data.customerId) throw new Error('O valor entregue é menor que o total. Escolhe um cliente para registar a dívida.');
        requestedStatus = 'caderneta';
        initialPaid = given;
      }
      let paymentStatus: 'pago' | 'caderneta' | 'parcial' = requestedStatus;
      let paidAmount = requestedStatus === 'pago' ? total : 0;

      if (requestedStatus === 'caderneta') {
        paidAmount = Math.min(initialPaid + creditUsed, total);
        paymentStatus = calculatePaymentStatus(total, paidAmount);
      }

      const cashGiven = Math.max(0, data.cashGiven ?? 0);
      const change = requestedStatus === 'pago' ? Math.max(0, cashGiven - dueAfterCredit) : 0;
      const changeKept = Math.min(changeToCredit, change);
      const changeReturned = Math.max(0, change - changeKept);

      await executor.insert(invoices).values({
        id: invoiceId,
        number,
        customerId: data.customerId,
        total,
        totalCost,
        paymentStatus,
        paidAmount,
        creditUsed,
        cashGiven,
        changeReturned,
        changeKept,
      });

      for (const item of itemsWithCost) {
        await executor.insert(invoiceItems).values({
          id: randomUUID(),
          invoiceId,
          productId: item.productId,
          productName: item.productName,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          unitCost: item.unitCost ?? 0,
          subtotal: item.quantity * item.unitPrice,
        });

        // Produtos de quantidade desconhecida (bolinho, pipoca) não mexem no stock.
        if (byId.get(item.productId)?.trackStock !== false) {
          await this.inventory.addMovement(
            { productId: item.productId, type: 'saida', quantity: item.quantity, reason: 'venda', relatedInvoiceId: invoiceId },
            executor,
          );
        }
      }

      if (data.customerId && creditUsed > 0) {
        await this.credits.add(data.customerId, -creditUsed, `Usado na fatura #${number}`, invoiceId, executor);
      }
      if (data.customerId && changeKept > 0) {
        await this.credits.add(data.customerId, changeKept, `Troco deixado na fatura #${number}`, invoiceId, executor);
      }

      await enqueueSync(executor, 'invoices', invoiceId, 'insert', { number, total, totalCost });

      return invoiceId;
    });

    // Poupança incide sobre LUCRO real (total - custo), não sobre a receita bruta.
    const [invoice] = await this.db.select().from(invoices).where(eq(invoices.id, invoiceId));
    if (invoice.paidAmount > 0) {
      const profitMargin = invoice.total > 0 ? (invoice.total - invoice.totalCost) / invoice.total : 0;
      await this.savings.autoDeductFromProfit(invoice.paidAmount * profitMargin, 'venda');
    }

    return invoiceId;
  }

  // Registar pagamento de uma dívida (parcial ou total). Nunca recebe mais do que falta.
  async registerPayment(invoiceId: string, amount: number) {
    if (!(amount > 0)) throw new Error('Indica um valor maior que zero.');

    const result = await this.db.transaction(async (tx) => {
      const [invoice] = await tx.select().from(invoices).where(eq(invoices.id, invoiceId));
      if (!invoice) throw new Error('Fatura não encontrada');
      if (invoice.status !== 'emitida') throw new Error('Esta fatura foi anulada.');

      const remaining = invoice.total - invoice.paidAmount;
      if (amount > remaining + 1e-9) throw new Error('O valor é maior do que a dívida em aberto.');

      const newPaidAmount = invoice.paidAmount + amount;
      const newStatus = calculatePaymentStatus(invoice.total, newPaidAmount);

      await tx.insert(debtPayments).values({ id: randomUUID(), invoiceId, amount });
      await tx.update(invoices).set({ paidAmount: newPaidAmount, paymentStatus: newStatus }).where(eq(invoices.id, invoiceId));

      return { newStatus, invoice };
    });

    // Pagamento parcial: o lucro embutido é proporcional ao valor recebido.
    const { invoice } = result;
    const profitMargin = invoice.total > 0 ? (invoice.total - invoice.totalCost) / invoice.total : 0;
    await this.savings.autoDeductFromProfit(amount * profitMargin, 'pagamento de caderneta');

    return result.newStatus;
  }

  // Todas as dívidas em aberto (faturas anuladas não contam), agrupadas por cliente
  async getDebtsByCustomer() {
    return this.db
      .select({
        customerId: invoices.customerId,
        customerName: customers.name,
        customerPhone: customers.phone,
        totalOwed: sql<number>`SUM(${invoices.total} - ${invoices.paidAmount})`,
        invoiceCount: sql<number>`COUNT(*)`,
        oldestDebtDate: sql<Date>`MIN(${invoices.createdAt})`,
        lastPurchaseDate: sql<Date>`MAX(${invoices.createdAt})`,
      })
      .from(invoices)
      .innerJoin(customers, eq(customers.id, invoices.customerId))
      .where(OPEN_DEBT)
      .groupBy(invoices.customerId);
  }

  async getDebtsForCustomer(customerId: string) {
    return this.db
      .select()
      .from(invoices)
      .where(and(eq(invoices.customerId, customerId), OPEN_DEBT))
      .orderBy(desc(invoices.createdAt));
  }

  private async getNextNumber(tx: Db) {
    const [last] = await tx
      .select({ number: invoices.number })
      .from(invoices)
      .orderBy(desc(invoices.number))
      .limit(1);

    return (last?.number ?? 0) + 1;
  }

  async findWithItems(invoiceId: string) {
    const [invoice] = await this.db
      .select({
        id: invoices.id, number: invoices.number, total: invoices.total, createdAt: invoices.createdAt,
        status: invoices.status, paymentStatus: invoices.paymentStatus, paidAmount: invoices.paidAmount,
        customerId: invoices.customerId, customerName: customers.name, customerPhone: customers.phone,
        creditUsed: invoices.creditUsed, cashGiven: invoices.cashGiven,
        changeReturned: invoices.changeReturned, changeKept: invoices.changeKept,
      })
      .from(invoices)
      .leftJoin(customers, eq(customers.id, invoices.customerId))
      .where(eq(invoices.id, invoiceId));

    const items = await this.db.select().from(invoiceItems).where(eq(invoiceItems.invoiceId, invoiceId));
    return { ...invoice, items };
  }

  async findByCustomer(customerId: string) {
    return this.db
      .select()
      .from(invoices)
      .where(eq(invoices.customerId, customerId))
      .orderBy(desc(invoices.number));
  }

  // Dívidas com mais de X dias — usado para o lembrete diário.
  async getStaleDebts(daysThreshold: number) {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - daysThreshold);

    return this.db
      .select({
        customerId: invoices.customerId,
        customerName: customers.name,
        totalOwed: sql<number>`SUM(${invoices.total} - ${invoices.paidAmount})`,
        oldestDebtDate: sql<Date>`MIN(${invoices.createdAt})`,
      })
      .from(invoices)
      .innerJoin(customers, eq(customers.id, invoices.customerId))
      .where(and(OPEN_DEBT, lt(invoices.createdAt, cutoff)))
      .groupBy(invoices.customerId);
  }

  async cancelInvoice(invoiceId: string, reason: string) {
    return this.db.transaction(async (tx) => {
      const executor = tx as unknown as Db;
      const [invoice] = await executor.select().from(invoices).where(eq(invoices.id, invoiceId));
      if (!invoice) throw new Error('Fatura não encontrada');
      if (invoice.status === 'anulada') throw new Error('Esta fatura já foi anulada.');

      const items = await executor.select().from(invoiceItems).where(eq(invoiceItems.invoiceId, invoiceId));
      const trackedRows = await executor
        .select({ id: products.id, trackStock: products.trackStock })
        .from(products)
        .where(inArray(products.id, items.map((i) => i.productId)));
      const untracked = new Set(trackedRows.filter((p) => !p.trackStock).map((p) => p.id));

      for (const item of items) {
        if (untracked.has(item.productId)) continue;
        await this.inventory.addMovement(
          {
            productId: item.productId,
            type: 'entrada',
            quantity: item.quantity,
            reasonCategory: 'ajuste',
            reason: `Venda anulada · Fatura #${invoice.number}: ${reason}`,
            relatedInvoiceId: invoiceId,
          },
          executor,
        );
      }

      // Crédito do cliente gasto nesta fatura volta para ele.
      if (invoice.customerId) {
        const [used] = await executor
          .select({ total: sql<number>`COALESCE(SUM(-${customerCredits.amount}), 0)` })
          .from(customerCredits)
          .where(and(eq(customerCredits.invoiceId, invoiceId), sql`${customerCredits.amount} < 0`));
        if ((used?.total ?? 0) > 0) {
          await this.credits.add(invoice.customerId, used.total, `Anulação da fatura #${invoice.number}`, invoiceId, executor);
        }
      }

      await executor.update(invoices).set({ status: 'anulada' }).where(eq(invoices.id, invoiceId));
    });
  }

  /** Lista paginada com filtro no SQL (antes o filtro era feito só sobre a página carregada). */
  async findPage(filter: InvoiceListFilter, limit: number, offset: number) {
    const where =
      filter === 'anulada' ? eq(invoices.status, 'anulada')
      : filter === 'todas' ? eq(invoices.status, 'emitida')
      : and(eq(invoices.status, 'emitida'), eq(invoices.paymentStatus, filter));

    return this.db
      .select({
        id: invoices.id, number: invoices.number, total: invoices.total, createdAt: invoices.createdAt,
        paymentStatus: invoices.paymentStatus, status: invoices.status, customerName: customers.name,
      })
      .from(invoices)
      .leftJoin(customers, eq(customers.id, invoices.customerId))
      .where(where)
      .orderBy(desc(invoices.number))
      .limit(limit)
      .offset(offset);
  }

  findAllActive(limit: number, offset: number) {
    return this.findPage('todas', limit, offset);
  }

  /**
   * "Em que faturas aparece este produto e quanto vendi dele?"
   * Pesquisa pelo nome guardado na fatura (inclui variedades e produtos
   * entretanto renomeados/eliminados). Faturas anuladas aparecem marcadas
   * mas não entram nos totais.
   */
  async searchByProduct(term: string, limit = 100) {
    const q = `%${term.trim().replace(/[%_]/g, '')}%`;
    if (q === '%%') return { rows: [], totalQuantity: 0, totalRevenue: 0, invoiceCount: 0 };

    const rows = await this.db
      .select({
        invoiceId: invoices.id,
        number: invoices.number,
        createdAt: invoices.createdAt,
        status: invoices.status,
        paymentStatus: invoices.paymentStatus,
        customerName: customers.name,
        productName: invoiceItems.productName,
        quantity: invoiceItems.quantity,
        unitPrice: invoiceItems.unitPrice,
        subtotal: invoiceItems.subtotal,
      })
      .from(invoiceItems)
      .innerJoin(invoices, eq(invoices.id, invoiceItems.invoiceId))
      .leftJoin(customers, eq(customers.id, invoices.customerId))
      .where(like(invoiceItems.productName, q))
      .orderBy(desc(invoices.number))
      .limit(limit);

    const valid = rows.filter((r) => r.status === 'emitida');
    return {
      rows,
      totalQuantity: valid.reduce((s, r) => s + r.quantity, 0),
      totalRevenue: valid.reduce((s, r) => s + r.subtotal, 0),
      invoiceCount: new Set(valid.map((r) => r.invoiceId)).size,
    };
  }

  /** Resumo de compras de um cliente: pago na hora vs. passado pela caderneta. */
  async getCustomerPurchaseBreakdown(customerId: string) {
    const rows = await this.db
      .select({
        id: invoices.id,
        total: invoices.total,
        paidAmount: invoices.paidAmount,
        paymentStatus: invoices.paymentStatus,
        hadDebtPayments: sql<number>`(SELECT COUNT(*) FROM ${debtPayments} WHERE ${debtPayments.invoiceId} = ${invoices.id})`,
      })
      .from(invoices)
      .where(and(eq(invoices.customerId, customerId), eq(invoices.status, 'emitida')));

    let paidUpfront = 0, viaCaderneta = 0, stillOwed = 0, upfrontCount = 0, cadernetaCount = 0;
    for (const r of rows) {
      const wasCaderneta = r.paymentStatus !== 'pago' || r.hadDebtPayments > 0;
      if (wasCaderneta) {
        viaCaderneta += r.total;
        cadernetaCount++;
        stillOwed += r.total - r.paidAmount;
      } else {
        paidUpfront += r.total;
        upfrontCount++;
      }
    }
    return { paidUpfront, viaCaderneta, stillOwed, upfrontCount, cadernetaCount, total: paidUpfront + viaCaderneta };
  }
}
