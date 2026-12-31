import { sql } from 'drizzle-orm';
import { index, integer, real, sqliteTable, text } from 'drizzle-orm/sqlite-core';
import { customers } from './customers';

// Crédito do cliente (troco que ficou guardado). Ledger: amount > 0 = o cliente
// deixou dinheiro; amount < 0 = foi devolvido ou usado numa compra.
// Saldo = soma. Nunca é receita até ser usado numa fatura.
export const customerCredits = sqliteTable('customer_credits', {
  id: text('id').primaryKey(),
  customerId: text('customer_id').notNull().references(() => customers.id),
  amount: real('amount').notNull(),
  reason: text('reason'),
  invoiceId: text('invoice_id'),

  createdAt: integer('created_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
  syncedAt: integer('synced_at', { mode: 'timestamp' }),
}, (t) => [index('idx_credit_customer').on(t.customerId)]);
