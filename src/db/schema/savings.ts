import { sql } from 'drizzle-orm';
import { integer, real, sqliteTable, text } from 'drizzle-orm/sqlite-core';

// Ledger simples (mesmo padrão do stock): nunca editamos um "saldo",
// só somamos entradas e saídas — saldo é sempre calculado, nunca guardado.
export const savingsTransactions = sqliteTable('savings_transactions', {
  id: text('id').primaryKey(),
  type: text('type', { enum: ['deposito', 'levantamento'] }).notNull(),
  amount: real('amount').notNull(),
  reason: text('reason'), // ex: "10% da venda #23", "emergência - remédio"
  auto: integer('auto', { mode: 'boolean' }).notNull().default(false), // distingue dedução automática de ação manual

  createdAt: integer('created_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
  syncedAt: integer('synced_at', { mode: 'timestamp' }),
});