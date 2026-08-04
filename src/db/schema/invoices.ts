import { sql } from "drizzle-orm";
import { integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { customers } from "./customers";
import { products } from "./products";

export const invoices = sqliteTable('invoices', {
    id: text('id').primaryKey(),
    number: integer('number').notNull(),
    customerId: text('customer_id').references(() => customers.id),
    status: text('status', { enum: ['emitida', 'anulada'] }).notNull().default('emitida'),
    paymentStatus: text('payment_status', { enum: ['pago', 'caderneta', 'parcial'] }).notNull().default('pago'),
    paidAmount: real('paid_amount').notNull().default(0),
    total: real('total').notNull(),
    totalCost: real('total_cost').notNull().default(0), 

    createdAt: integer('created_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
    syncedAt: integer('synced_at', { mode: 'timestamp' }),
})

export const invoiceItems = sqliteTable('invoice_items', {
    id: text('id').primaryKey(),
    invoiceId: text('invoice_id').notNull().references(() => invoices.id),
    productId: text('product_id').notNull().references(() => products.id),
    productName: text('product_name').notNull(),
    quantity: real('quantity').notNull(),
    unitPrice: real('unit_price').notNull(),
    unitCost: real('unit_cost').notNull().default(0),
    subtotal: real('subtotal').notNull()

})