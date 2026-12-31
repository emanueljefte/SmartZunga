import { sql } from 'drizzle-orm';
import { index, integer, real, sqliteTable, text } from 'drizzle-orm/sqlite-core';

export const expenses = sqliteTable('expenses', {
  id: text('id').primaryKey(),
  type: text('type', { enum: ['gasto', 'extra', 'retirada_pessoal'] }).notNull(),
  category: text('category').notNull(),
  description: text('description'),
  amount: real('amount').notNull(),

  createdAt: integer('created_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
  deletedAt: integer('deleted_at', { mode: 'timestamp' }),
  syncedAt: integer('synced_at', { mode: 'timestamp' }),
}, (t) => [index('idx_expenses_created').on(t.createdAt)]);
