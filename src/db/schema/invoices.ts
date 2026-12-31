import { index, integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";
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
    /** Crédito do cliente usado nesta fatura. */
    creditUsed: real('credit_used').notNull().default(0),
    /** Valor que o cliente entregou (0 = não registado). */
    cashGiven: real('cash_given').notNull().default(0),
    /** Troco devolvido ao cliente na hora. */
    changeReturned: real('change_returned').notNull().default(0),
    /** Troco que o cliente deixou guardado (virou crédito). */
    changeKept: real('change_kept').notNull().default(0),

    createdAt: integer('created_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date()),
    syncedAt: integer('synced_at', { mode: 'timestamp' }),
}, (t) => [
    index('idx_invoices_created').on(t.createdAt),
    index('idx_invoices_customer').on(t.customerId),
    index('idx_invoices_status').on(t.status, t.paymentStatus),
])

export const invoiceItems = sqliteTable('invoice_items', {
    id: text('id').primaryKey(),
    invoiceId: text('invoice_id').notNull().references(() => invoices.id),
    productId: text('product_id').notNull().references(() => products.id),
    productName: text('product_name').notNull(),
    quantity: real('quantity').notNull(),
    unitPrice: real('unit_price').notNull(),
    unitCost: real('unit_cost').notNull().default(0),
    subtotal: real('subtotal').notNull()

}, (t) => [
    index('idx_items_invoice').on(t.invoiceId),
    index('idx_items_product').on(t.productId),
])