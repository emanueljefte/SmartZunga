import { and, desc, eq, gte, isNull, sql } from 'drizzle-orm';
import { invoiceItems, invoices, productCategories, products } from '../db/schema';
import { stockSubquery } from '../db/stock';
import { BaseRepository } from './base.repository';
import { enqueueSync } from './sync-queue.helper';

export type ProductKind = 'venda' | 'insumo' | 'complemento';
export type ProductUnit = 'unidade' | 'kg' | 'litro' | 'pacote';

export type NewProduct = {
  name: string;
  unit: ProductUnit;
  salePrice: number;
  costPrice?: number;
  categoryId: string | null;
  kind?: ProductKind;
  trackStock?: boolean;
  groupName?: string | null;
  derivedFromId?: string | null;
  yieldRatio?: number;
  purchaseLabel?: string | null;
  purchaseFactor?: number;
  howMade?: 'revenda' | 'faco_sei' | 'faco_nao_sei';
};

/** Nome completo para exibir/pesquisar: "Gasosa Laranja". */
export function fullProductName(p: { name: string; groupName?: string | null }): string {
  return p.groupName ? `${p.groupName} ${p.name}` : p.name;
}

export class ProductRepository extends BaseRepository<typeof products> {
  protected table = products;
  protected tableName = 'products';

  create(data: NewProduct) {
    return this.insert(data);
  }

  async createWithId(id: string, data: NewProduct & { photoUri?: string | null }) {
    const record = { id, ...data };
    await this.db.insert(products).values(record);
    await enqueueSync(this.db, 'products', id, 'insert', record);
    return id;
  }

  async update(id: string, data: Partial<NewProduct & { photoUri?: string | null }>) {
    return this.patch(id, data);
  }

  /**
   * Produtos vendáveis (kind != 'insumo'), ordenados pelos mais vendidos nos
   * últimos 30 dias (faturas anuladas não contam). O stock vem da MESMA
   * subquery usada no Estoque, por isso os números coincidem.
   */
  async findAllForSale() {
    const since = new Date();
    since.setDate(since.getDate() - 30);
    const stk = stockSubquery(this.db);

    const sales = this.db
      .select({
        productId: invoiceItems.productId,
        qty: sql<number>`SUM(${invoiceItems.quantity})`.as('sales_qty'),
      })
      .from(invoiceItems)
      .innerJoin(invoices, eq(invoices.id, invoiceItems.invoiceId))
      .where(and(eq(invoices.status, 'emitida'), gte(invoices.createdAt, since)))
      .groupBy(invoiceItems.productId)
      .as('sls');

    return this.db
      .select({
        id: products.id,
        name: products.name,
        groupName: products.groupName,
        unit: products.unit,
        kind: products.kind,
        howMade: products.howMade,
        trackStock: products.trackStock,
        salePrice: products.salePrice,
        costPrice: products.costPrice,
        purchaseLabel: products.purchaseLabel,
        purchaseFactor: products.purchaseFactor,
        photoUri: products.photoUri,
        salesCount: sql<number>`COALESCE(${sales.qty}, 0)`,
        stock: sql<number>`COALESCE(${stk.stock}, 0)`,
      })
      .from(products)
      .leftJoin(stk, eq(stk.productId, products.id))
      .leftJoin(sales, eq(sales.productId, products.id))
      .where(and(isNull(products.deletedAt), sql`${products.kind} != 'insumo'`))
      .orderBy(desc(sql`COALESCE(${sales.qty}, 0)`), products.name);
  }

  async findAllWithStockAndCategory() {
    const stk = stockSubquery(this.db);
    return this.db
      .select({
        id: products.id,
        name: products.name,
        groupName: products.groupName,
        unit: products.unit,
        kind: products.kind,
        howMade: products.howMade,
        trackStock: products.trackStock,
        salePrice: products.salePrice,
        costPrice: products.costPrice,
        purchaseLabel: products.purchaseLabel,
        purchaseFactor: products.purchaseFactor,
        photoUri: products.photoUri,
        categoryId: products.categoryId,
        categoryName: productCategories.name,
        stock: sql<number>`COALESCE(${stk.stock}, 0)`,
      })
      .from(products)
      .leftJoin(stk, eq(stk.productId, products.id))
      .leftJoin(productCategories, eq(productCategories.id, products.categoryId))
      .where(isNull(products.deletedAt));
  }

  async countActive(): Promise<number> {
    const [result] = await this.db.select({ count: sql<number>`COUNT(*)` }).from(products).where(and(isNull(products.deletedAt), eq(products.kind, 'venda')));
    return result?.count ?? 0;
  }

  /** Nomes de grupos já usados (para sugerir "Gasosa" ao criar uma nova variedade). */
  async listGroupNames(): Promise<string[]> {
    const rows = await this.db
      .selectDistinct({ groupName: products.groupName })
      .from(products)
      .where(and(isNull(products.deletedAt), sql`${products.groupName} IS NOT NULL`));
    return rows.map((r) => r.groupName!).filter(Boolean).sort((a, b) => a.localeCompare(b, 'pt'));
  }
}
