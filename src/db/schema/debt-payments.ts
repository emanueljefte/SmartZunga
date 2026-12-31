import { sql } from 'drizzle-orm';
import { index, integer, real, sqliteTable, text } from 'drizzle-orm/sqlite-core';
import { invoices } from './invoices';

// Ledger de pagamentos — permite histórico de "pagou 2000 dia 3, pagou mais 3000 dia 10"
// em vez de só um número final, o que ajuda ela a lembrar/mostrar ao cliente.
export const debtPayments = sqliteTable('debt_payments', {
  id: text('id').primaryKey(),
  invoiceId: text('invoice_id').notNull().references(() => invoices.id),
  amount: real('amount').notNull(),

  createdAt: integer('created_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
  syncedAt: integer('synced_at', { mode: 'timestamp' }),
}, (t) => [index('idx_debt_invoice').on(t.invoiceId)]);
