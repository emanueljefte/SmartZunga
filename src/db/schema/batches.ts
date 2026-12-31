import { sql } from 'drizzle-orm';
import { index, integer, real, sqliteTable, text } from 'drizzle-orm/sqlite-core';
import { products } from './products';

// Leva: uma "fornada" de um produto cuja quantidade não se sabe contar
// (pipoca, bolinho). Guarda o que foi gasto; as vendas do produto entre
// startedAt e closedAt são o ganho da leva. Só uma leva aberta por produto.
export const productionBatches = sqliteTable('production_batches', {
  id: text('id').primaryKey(),
  productId: text('product_id').notNull().references(() => products.id),
  status: text('status', { enum: ['aberta', 'fechada'] }).notNull().default('aberta'),
  suppliesCost: real('supplies_cost').notNull().default(0),
  extraCost: real('extra_cost').notNull().default(0),
  salesTotal: real('sales_total').notNull().default(0),
  startedAt: integer('started_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
  closedAt: integer('closed_at', { mode: 'timestamp' }),
  syncedAt: integer('synced_at', { mode: 'timestamp' }),
}, (t) => [
  index('idx_batch_product').on(t.productId, t.status),
  index('idx_batch_started').on(t.startedAt),
]);

export const batchIngredients = sqliteTable('batch_ingredients', {
  id: text('id').primaryKey(),
  batchId: text('batch_id').notNull().references(() => productionBatches.id),
  ingredientId: text('ingredient_id').notNull().references(() => products.id),
  quantity: real('quantity').notNull(),
  unitCost: real('unit_cost').notNull().default(0),
}, (t) => [index('idx_batching_batch').on(t.batchId)]);
