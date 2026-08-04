import { and, desc, eq, sql } from 'drizzle-orm';
import type { ExpoSQLiteDatabase } from 'drizzle-orm/expo-sqlite';
import { randomUUID } from 'expo-crypto';
import { customers, debtPayments, invoiceItems, invoices, products } from '../db/schema';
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
  items: NewInvoiceItem[];
};

export class InvoiceRepository {
  private inventory: InventoryRepository;
  private savings: SavingsRepository;

  constructor(private db: ExpoSQLiteDatabase<any>) {
    this.inventory = new InventoryRepository(db);
    this.savings = new SavingsRepository(db);
  }

  async create(data: NewInvoice) {
    const invoiceId = await this.db.transaction(async (tx) => {
      const number = await this.getNextNumber(tx);
      const invoiceId = randomUUID();

      const itemsWithCost = await Promise.all(
      data.items.map(async (item) => {
        if (item.unitCost !== undefined) return item;
        const [product] = await tx.select({ costPrice: products.costPrice }).from(products).where(eq(products.id, item.productId));
        return { ...item, unitCost: product?.costPrice ?? 0 };
      })
    );

    const total = itemsWithCost.reduce((sum, i) => sum + i.quantity * i.unitPrice, 0);
    const totalCost = itemsWithCost.reduce((sum, i) => sum + i.quantity * (i.unitCost ?? 0), 0);
      
      const paymentStatus = data.paymentStatus ?? 'pago';

      
      await tx.insert(invoices).values({
        id: invoiceId,
        number,
        customerId: data.customerId,
        total,
        totalCost,
        paymentStatus,
        paidAmount: paymentStatus === 'pago' ? total : 0, // fiado nasce sem nada pago
      });

      for (const item of itemsWithCost) {
        const itemId = randomUUID();
        const subtotal = item.quantity * item.unitPrice;

        await tx.insert(invoiceItems).values({
          id: itemId,
          invoiceId,
          productId: item.productId,
          productName: item.productName,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          unitCost: item.unitCost ?? 0,
          subtotal,
        });

        await this.inventory.addMovement({
          productId: item.productId,
          type: 'saida',
          quantity: item.quantity,
          reason: 'venda',
          relatedInvoiceId: invoiceId,
        });
      }

      await enqueueSync(tx, 'invoices', invoiceId, 'insert', { number, total, totalCost });

      return invoiceId;
    });

    // Poupança incide sobre LUCRO real (total - custo), não sobre a receita bruta.
  const [invoice] = await this.db.select().from(invoices).where(eq(invoices.id, invoiceId));
  
    if (invoice.paymentStatus === 'pago') {
      const profit = invoice.total - invoice.totalCost;
      await this.savings.autoDeductFromProfit(profit, `venda`);
    }

    return invoiceId
  }

  // 2. Registar pagamento de uma dívida (parcial ou total)
  async registerPayment(invoiceId: string, amount: number) {
    const newStatus = await this.db.transaction(async (tx) => {
      const [invoice] = await tx.select().from(invoices).where(eq(invoices.id, invoiceId));
      if (!invoice) throw new Error('Fatura não encontrada');

      const newPaidAmount = invoice.paidAmount + amount;
      const newStatus = newPaidAmount >= invoice.total ? 'pago' : 'parcial';

      await tx.insert(debtPayments).values({ id: randomUUID(), invoiceId, amount });
      await tx.update(invoices).set({ paidAmount: newPaidAmount, paymentStatus: newStatus }).where(eq(invoices.id, invoiceId));

      return {newStatus, invoice};
    });

    // Pagamento parcial de caderneta: o lucro embutido nesse valor é
  // proporcional (ex: se a fatura tem 40% de margem, 40% do valor
  // recebido agora é lucro) — evita reservar mais do que o real quando
  // ainda falta receber parte da dívida.
    const { invoice } = newStatus;
  const profitMargin = invoice.total > 0 ? (invoice.total - invoice.totalCost) / invoice.total : 0;
  const profitPortion = amount * profitMargin;
  await this.savings.autoDeductFromProfit(profitPortion, 'pagamento de caderneta');

  return newStatus.newStatus;
  }

  // 3. Todas as dívidas em aberto, agrupadas por cliente
  async getDebtsByCustomer() {
    return this.db
      .select({
        customerId: invoices.customerId,
        customerName: customers.name,
        customerPhone: customers.phone,
        totalOwed: sql<number>`SUM(${invoices.total} - ${invoices.paidAmount})`,
        invoiceCount: sql<number>`COUNT(*)`,
      })
      .from(invoices)
      .innerJoin(customers, eq(customers.id, invoices.customerId))
      .where(sql`${invoices.paymentStatus} != 'pago'`)
      .groupBy(invoices.customerId);
  }

  async getDebtsForCustomer(customerId: string) {
    return this.db
      .select()
      .from(invoices)
      .where(and(eq(invoices.customerId, customerId), sql`${invoices.paymentStatus} != 'pago'`))
      .orderBy(desc(invoices.createdAt));
  }

  private async getNextNumber(tx: ExpoSQLiteDatabase<any>) {
    const [last] = await tx
      .select({ number: invoices.number })
      .from(invoices)
      .orderBy(desc(invoices.number))
      .limit(1);

    return (last?.number ?? 0) + 1;
  }

  async findWithItems(invoiceId: string) {
    const [invoice] = await this.db.select().from(invoices).where(eq(invoices.id, invoiceId));
    const items = await this.db
      .select()
      .from(invoiceItems)
      .where(eq(invoiceItems.invoiceId, invoiceId));

    return { ...invoice, items };
  }

  async findAll() {
    return this.db.select().from(invoices).orderBy(desc(invoices.number));
  }

  async findByCustomer(customerId: string) {
    return this.db
      .select()
      .from(invoices)
      .where(eq(invoices.customerId, customerId))
      .orderBy(desc(invoices.number));
  }
}


