// db/schema/product-suppliers.ts
import { sql } from 'drizzle-orm';
import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';
import { customers } from './customers';
import { products } from './products';

// Junção N:N — um produto pode ter vários fornecedores, um fornecedor
// pode fornecer vários produtos.
export const productSuppliers = sqliteTable('product_suppliers', {
  id: text('id').primaryKey(),
  productId: text('product_id').notNull().references(() => products.id),
  supplierId: text('supplier_id').notNull().references(() => customers.id),

  createdAt: integer('created_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
});