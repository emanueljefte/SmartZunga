import { and, desc, eq, gte, inArray, lte, sql } from 'drizzle-orm';
import type { ExpoSQLiteDatabase } from 'drizzle-orm/expo-sqlite';
import { randomUUID } from 'expo-crypto';
import { batchIngredients, productIngredients, invoiceItems, invoices, productionBatches, products } from '../db/schema';
import { roundQty } from '../db/stock';
import { ExpenseRepository } from './expense.repository';
import { InventoryRepository } from './inventory.repository';
import { enqueueSync } from './sync-queue.helper';

type Db = ExpoSQLiteDatabase<any>;

export type BatchSummary = {
  id: string;
  productId: string;
  productName: string;
  status: 'aberta' | 'fechada';
  startedAt: Date;
  closedAt: Date | null;
  suppliesCost: number;
  extraCost: number;
  salesTotal: number;
  totalCost: number;
  profit: number;
  days: number;
  profitPerDay: number;
};

const DAY = 86400000;

function daysBetween(a: Date, b: Date) {
  const s = new Date(a); s.setHours(0, 0, 0, 0);
  const e = new Date(b); e.setHours(0, 0, 0, 0);
  return Math.max(1, Math.round((e.getTime() - s.getTime()) / DAY) + 1);
}

/** Levas: fornadas de produtos cuja quantidade não se sabe contar (pipoca, bolinho). */
export class BatchRepository {
  private inventory: InventoryRepository;
  constructor(private db: Db) {
    this.inventory = new InventoryRepository(db);
  }

  /** Vendas (não anuladas) do produto desde o início da leva. */
  private async salesOf(productId: string, from: Date, to: Date, executor: Db = this.db): Promise<number> {
    const [r] = await executor
      .select({ total: sql<number>`COALESCE(SUM(${invoiceItems.subtotal}), 0)` })
      .from(invoiceItems)
      .innerJoin(invoices, eq(invoices.id, invoiceItems.invoiceId))
      .where(
        and(
          eq(invoiceItems.productId, productId),
          eq(invoices.status, 'emitida'),
          gte(invoices.createdAt, from),
          lte(invoices.createdAt, to),
        ),
      );
    return r?.total ?? 0;
  }

  private async toSummary(row: typeof productionBatches.$inferSelect, executor: Db = this.db): Promise<BatchSummary> {
    const [prod] = await executor.select({ name: products.name, groupName: products.groupName }).from(products).where(eq(products.id, row.productId));
    const end = row.closedAt ?? new Date();
    const sales = row.status === 'fechada' ? row.salesTotal : await this.salesOf(row.productId, row.startedAt, end, executor);
    const totalCost = row.suppliesCost + row.extraCost;
    const days = daysBetween(row.startedAt, end);
    const profit = sales - totalCost;
    return {
      id: row.id,
      productId: row.productId,
      productName: prod ? (prod.groupName ? `${prod.groupName} ${prod.name}` : prod.name) : 'Produto',
      status: row.status,
      startedAt: row.startedAt,
      closedAt: row.closedAt,
      suppliesCost: row.suppliesCost,
      extraCost: row.extraCost,
      salesTotal: sales,
      totalCost,
      profit,
      days,
      profitPerDay: Math.round(profit / days),
    };
  }

  async getOpen(productId: string) {
    const [row] = await this.db
      .select()
      .from(productionBatches)
      .where(and(eq(productionBatches.productId, productId), eq(productionBatches.status, 'aberta')))
      .limit(1);
    return row ? this.toSummary(row) : null;
  }

  /** Todas as levas abertas (para lembretes). */
  async listOpen() {
    const rows = await this.db.select().from(productionBatches).where(eq(productionBatches.status, 'aberta'));
    return Promise.all(rows.map((r) => this.toSummary(r)));
  }

  async listClosed(limit = 30, productId?: string) {
    const rows = await this.db
      .select()
      .from(productionBatches)
      .where(productId ? and(eq(productionBatches.status, 'fechada'), eq(productionBatches.productId, productId)) : eq(productionBatches.status, 'fechada'))
      .orderBy(desc(productionBatches.closedAt))
      .limit(limit);
    return Promise.all(rows.map((r) => this.toSummary(r)));
  }

  /** Insumos usados na última leva do produto (para "repetir a última"). */
  async getLastIngredients(productId: string) {
    const [last] = await this.db
      .select()
      .from(productionBatches)
      .where(eq(productionBatches.productId, productId))
      .orderBy(desc(productionBatches.startedAt))
      .limit(1);
    if (!last) {
      // Ainda sem leva: usa o que foi dito no cadastro (quantidade por leva).
      const base = await this.db
        .select({ ingredientId: productIngredients.ingredientId, quantity: productIngredients.quantityPerUnit, name: products.name, unit: products.unit })
        .from(productIngredients)
        .innerJoin(products, eq(products.id, productIngredients.ingredientId))
        .where(eq(productIngredients.productId, productId));
      return base;
    }
    return this.db
      .select({ ingredientId: batchIngredients.ingredientId, quantity: batchIngredients.quantity, name: products.name, unit: products.unit })
      .from(batchIngredients)
      .innerJoin(products, eq(products.id, batchIngredients.ingredientId))
      .where(eq(batchIngredients.batchId, last.id));
  }

  /**
   * Abre a leva: gasta os insumos (falha sem gravar nada se faltar algum)
   * e guarda o custo. Só pode haver uma leva aberta por produto.
   */
  async open(productId: string, items: { ingredientId: string; quantity: number }[], extraCost = 0, extraNote?: string) {
    const clean = items.filter((i) => i.quantity > 0);
    if (clean.length === 0 && !(extraCost > 0)) throw new Error('Indica o que gastaste nesta leva.');

    return this.db.transaction(async (tx) => {
      const executor = tx as unknown as Db;
      const [existing] = await executor
        .select({ id: productionBatches.id })
        .from(productionBatches)
        .where(and(eq(productionBatches.productId, productId), eq(productionBatches.status, 'aberta')));
      if (existing) throw new Error('Já existe uma leva aberta deste produto. Fecha-a primeiro.');

      const [product] = await executor.select({ name: products.name }).from(products).where(eq(products.id, productId));
      const ing = clean.length
        ? await executor.select({ id: products.id, costPrice: products.costPrice }).from(products).where(inArray(products.id, clean.map((c) => c.ingredientId)))
        : [];
      const costOf = new Map(ing.map((i) => [i.id, i.costPrice ?? 0]));

      const batchId = randomUUID();
      let suppliesCost = 0;
      for (const item of clean) {
        const unitCost = costOf.get(item.ingredientId) ?? 0;
        suppliesCost += item.quantity * unitCost;
        await this.inventory.addMovement(
          { productId: item.ingredientId, type: 'saida', quantity: roundQty(item.quantity), reasonCategory: 'producao', reason: `Leva de ${product?.name ?? 'produto'}` },
          executor,
        );
      }

      const extra = Math.max(0, extraCost);
      if (extra > 0) {
        await new ExpenseRepository(executor).create({
          type: 'gasto',
          category: 'custo_compra',
          description: `Gastos da leva de ${product?.name ?? 'produto'}${extraNote ? ` (${extraNote})` : ''}`,
          amount: extra,
        });
      }

      const record = { id: batchId, productId, status: 'aberta' as const, suppliesCost, extraCost: extra };
      await executor.insert(productionBatches).values(record);
      await enqueueSync(executor, 'production_batches', batchId, 'insert', record);

      for (const item of clean) {
        const row = { id: randomUUID(), batchId, ingredientId: item.ingredientId, quantity: item.quantity, unitCost: costOf.get(item.ingredientId) ?? 0 };
        await executor.insert(batchIngredients).values(row);
        await enqueueSync(executor, 'batch_ingredients', row.id, 'insert', row);
      }
      return batchId;
    });
  }

  /** Fecha a leva ("Acabou") e devolve o resultado: custos, ganhos, dias e lucro. */
  async close(batchId: string): Promise<BatchSummary> {
    const [row] = await this.db.select().from(productionBatches).where(eq(productionBatches.id, batchId));
    if (!row) throw new Error('Leva não encontrada.');
    if (row.status === 'fechada') return this.toSummary(row);

    const closedAt = new Date();
    const salesTotal = await this.salesOf(row.productId, row.startedAt, closedAt);
    await this.db.update(productionBatches).set({ status: 'fechada', closedAt, salesTotal }).where(eq(productionBatches.id, batchId));
    await enqueueSync(this.db, 'production_batches', batchId, 'update', { status: 'fechada', closedAt, salesTotal });
    return this.toSummary({ ...row, status: 'fechada', closedAt, salesTotal });
  }
}

/** Frase simples do resultado de uma leva. */
export function batchResultText(s: BatchSummary): string {
  const kz = (n: number) => `${Math.round(n).toLocaleString('pt-AO')} Kz`;
  const dias = s.days === 1 ? '1 dia' : `${s.days} dias`;
  const custo = s.extraCost > 0 ? `${kz(s.totalCost)} (insumos ${kz(s.suppliesCost)} + outros gastos ${kz(s.extraCost)})` : kz(s.totalCost);
  const fim = s.profit >= 0
    ? `Lucro: ${kz(s.profit)}${s.days > 1 ? `, cerca de ${kz(s.profitPerDay)} por dia` : ''}.`
    : `Perdeste ${kz(-s.profit)} nesta leva.`;
  return `Gastaste ${custo}.\nVendeste ${kz(s.salesTotal)} em ${dias}.\n${fim}`;
}
