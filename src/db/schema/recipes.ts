import { sql } from 'drizzle-orm';
import { index, integer, real, sqliteTable, text } from 'drizzle-orm/sqlite-core';
import { products } from './products';

// Receita: quanto de cada insumo é gasto para fazer 1 unidade do produto
// (ex: bolinho <- 0.02 kg de farinha). Guardamos "por unidade" para a
// reposição funcionar seja qual for o tamanho do lote.
export const productIngredients = sqliteTable('product_ingredients', {
  id: text('id').primaryKey(),
  productId: text('product_id').notNull().references(() => products.id),
  ingredientId: text('ingredient_id').notNull().references(() => products.id),
  quantityPerUnit: real('quantity_per_unit').notNull(),

  createdAt: integer('created_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
}, (t) => [
  index('idx_ing_product').on(t.productId),
  index('idx_ing_ingredient').on(t.ingredientId),
]);

// Complementos: produtos que só podem ser vendidos junto do principal
// (muamba -> pago; sal para a pipoca -> grátis, preço 0).
export const productAddons = sqliteTable('product_addons', {
  id: text('id').primaryKey(),
  productId: text('product_id').notNull().references(() => products.id),
  addonId: text('addon_id').notNull().references(() => products.id),

  createdAt: integer('created_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
}, (t) => [
  index('idx_addon_product').on(t.productId),
  index('idx_addon_addon').on(t.addonId),
]);
