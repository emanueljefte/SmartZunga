import { sql } from "drizzle-orm";
import { integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { productCategories } from "./product-categories";

export const products = sqliteTable('products', {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    unit: text('unit', { enum: ['unidade', 'kg', 'litro', 'pacote'] }).notNull().default('unidade'),
    salePrice: real('sale_price').notNull(),
    costPrice: real('cost_price'),
    photoUri: text('photo_uri'),
    categoryId: text('category_id').references(() => productCategories.id),
    
    createdAt: integer('created_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
    updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
    deletedAt: integer('deleted_at', { mode: 'timestamp' }),
    syncedAt: integer('synced_at', { mode: 'timestamp' }),
})