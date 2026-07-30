import { desc, eq, sql } from 'drizzle-orm';
import { invoiceItems, products } from '../db/schema';
import { BaseRepository } from './base.repository';
import { enqueueSync } from './sync-queue.helper';

type NewProduct = {
  name: string;
  unit: 'unidade' | 'kg' | 'litro' | 'pacote';
  salePrice: number;
  costPrice?: number;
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

  update(id: string, data: Partial<NewProduct>) {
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
      })
      .from(products)
      .leftJoin(invoiceItems, eq(invoiceItems.productId, products.id))
      .groupBy(products.id)
      .orderBy(desc(sql`${countSales}`));
  }
}
