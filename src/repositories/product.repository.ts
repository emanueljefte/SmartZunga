import { desc, eq, isNull, sql } from 'drizzle-orm';
import { invoiceItems, productCategories, products, stockMovements } from '../db/schema';
import { BaseRepository } from './base.repository';
import { enqueueSync } from './sync-queue.helper';

type NewProduct = {
  name: string;
  unit: 'unidade' | 'kg' | 'litro' | 'pacote';
  salePrice: number;
  costPrice?: number;
  categoryId: string | null
};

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

  async findAllOrderedByPopularity() {
    const countSales = sql<number>`COALESCE(SUM(${invoiceItems.quantity}), 0)`;
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    return this.db
      .select({
        id: products.id,
        name: products.name,
        unit: products.unit,
        salePrice: products.salePrice,
        photoUri: products.photoUri,
        salesCount: countSales,
        stock: sql<number>`
                COALESCE(SUM(
                  CASE WHEN ${stockMovements.type} = 'saida'
                    THEN -${stockMovements.quantity}
                    ELSE ${stockMovements.quantity}
                  END
                ), 0)
              `,
      })
      .from(products)
      .leftJoin(invoiceItems, eq(invoiceItems.productId, products.id))
      .leftJoin(stockMovements, eq(stockMovements.productId, products.id))
      .where(isNull(products.deletedAt))
      .groupBy(products.id)
      .orderBy(desc(sql`${countSales}`));
  }

  async findAllWithStockAndCategory() {
    return this.db
      .select({
        id: products.id,
        name: products.name,
        unit: products.unit,
        salePrice: products.salePrice,
        costPrice: products.costPrice,
        photoUri: products.photoUri,
        categoryId: products.categoryId,
        categoryName: productCategories.name,
        stock: sql<number>`
        COALESCE(SUM(
          CASE WHEN ${stockMovements.type} = 'saida'
            THEN -${stockMovements.quantity}
            ELSE ${stockMovements.quantity}
          END
        ), 0)
      `,
      })
      .from(products)
      .leftJoin(stockMovements, eq(stockMovements.productId, products.id))
      .leftJoin(productCategories, eq(productCategories.id, products.categoryId))
      .where(isNull(products.deletedAt))
      .groupBy(products.id);
  }

  async countActive(): Promise<number> {
    const [result] = await this.db.select({ count: sql<number>`COUNT(*)` }).from(products).where(isNull(products.deletedAt));
    return result?.count ?? 0;
  }
}
