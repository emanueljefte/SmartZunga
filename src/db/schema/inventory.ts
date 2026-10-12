import { sql } from "drizzle-orm";
import { integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { products } from "./products";

export const stockMovements = sqliteTable('stock_movements', {
    id: text('id').primaryKey(),
    productId: text('product_id').notNull().references(() => products.id),
    type: text('type', { enum: ['entrada', 'ajuste', 'saida'] }),
    quantity: real('quantity').notNull(),
    reason: text('reason'),
    relatedInvoiceId: text('related_invoice_id'),
    unitCost: real('unit_cost'),
    reasonCategory: text('reason_category'),
    relatedExpenseId: text('related_expense_id'),

    createdAt: integer('created_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
    syncedAt: integer('synced_at', { mode: 'timestamp' }),
})