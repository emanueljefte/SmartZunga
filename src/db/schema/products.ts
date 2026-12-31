import { sql } from "drizzle-orm";
import { index, integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { productCategories } from "./product-categories";

export const products = sqliteTable('products', {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    unit: text('unit', { enum: ['unidade', 'kg', 'litro', 'pacote'] }).notNull().default('unidade'),
    salePrice: real('sale_price').notNull(),
    costPrice: real('cost_price'),
    photoUri: text('photo_uri'),
    categoryId: text('category_id').references(() => productCategories.id),

    // 'venda' = vendido normalmente | 'insumo' = matéria-prima (não aparece na venda)
    // | 'complemento' = só se vende junto de um produto principal (ex: muamba, sal)
    kind: text('kind', { enum: ['venda', 'insumo', 'complemento'] }).notNull().default('venda'),
    // false = quantidade desconhecida (bolinho, pipoca): vende-se sem bloqueio de stock
    trackStock: integer('track_stock', { mode: 'boolean' }).notNull().default(true),
    // Variedades: "Gasosa" (groupName) + "Laranja" (name)
    groupName: text('group_name'),
    // Produto resultante de transformação (salsicha crua -> frita)
    derivedFromId: text('derived_from_id'),
    yieldRatio: real('yield_ratio').notNull().default(1),
    // Compra por uma unidade e venda por outra (compra por kg, vende por unidade)
    purchaseLabel: text('purchase_label'),
    purchaseFactor: real('purchase_factor').notNull().default(1),
    // Como o produto chega às mãos: 'revenda' (compro e revendo) | 'faco_sei' (faço e sei quantos saem)
    // | 'faco_nao_sei' (faço e não sei quantos saem → levas)
    howMade: text('how_made', { enum: ['revenda', 'faco_sei', 'faco_nao_sei'] }).notNull().default('revenda'),

    createdAt: integer('created_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
    updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
    deletedAt: integer('deleted_at', { mode: 'timestamp' }),
    syncedAt: integer('synced_at', { mode: 'timestamp' }),
}, (t) => [
    index('idx_products_deleted').on(t.deletedAt),
    index('idx_products_category').on(t.categoryId),
])
