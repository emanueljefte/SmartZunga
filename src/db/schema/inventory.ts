import { sql } from "drizzle-orm";
import { index, integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { products } from "./products";

export const stockMovements = sqliteTable('stock_movements', {
    id: text('id').primaryKey(),
    productId: text('product_id').notNull().references(() => products.id),
    type: text('type', { enum: ['entrada', 'ajuste', 'saida'] }),
    quantity: real('quantity').notNull(),
    reason: text('reason'),
    relatedInvoiceId: text('related_invoice_id'),
    unitCost: real('unit_cost'),
    /** Gastos da compra (transporte, carregador) — entram no custo por unidade. */
    extraCost: real('extra_cost').notNull().default(0),
    reasonCategory: text('reason_category'),
    relatedExpenseId: text('related_expense_id'),
    supplierId: text('supplier_id'),

    createdAt: integer('created_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
    syncedAt: integer('synced_at', { mode: 'timestamp' }),
}, (t) => [
    index('idx_stock_product').on(t.productId),
    index('idx_stock_created').on(t.createdAt),
    index('idx_stock_supplier').on(t.supplierId),
])
