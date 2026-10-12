import { sql } from 'drizzle-orm';
import { integer, real, sqliteTable, text } from 'drizzle-orm/sqlite-core';

export const kixikilaGroups = sqliteTable('kixikila_groups', {
  id: text('id').primaryKey(),
  name: text('name').notNull(), // ex: "Kixikila das vizinhas"
  contributionAmount: real('contribution_amount').notNull(), // valor da quota por ronda
  frequency: text('frequency', { enum: ['semanal', 'mensal'] }).notNull(),
  startDate: integer('start_date', { mode: 'timestamp' }).notNull(),

  createdAt: integer('created_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
  deletedAt: integer('deleted_at', { mode: 'timestamp' }),
  syncedAt: integer('synced_at', { mode: 'timestamp' }),
});

export const kixikilaMembers = sqliteTable('kixikila_members', {
  id: text('id').primaryKey(),
  groupId: text('group_id').notNull().references(() => kixikilaGroups.id),
  name: text('name').notNull(),
  phone: text('phone'),
  turnOrder: integer('turn_order').notNull(), // 1, 2, 3... define a ordem de recebimento
  isMe: integer('is_me', { mode: 'boolean' }).notNull().default(false), // identifica a própria zungueira na lista

  createdAt: integer('created_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
});

// Uma ronda = 1 ciclo completo em que 1 membro recebe o total acumulado.
// Nasce automaticamente quando a ronda anterior fecha.
export const kixikilaRounds = sqliteTable('kixikila_rounds', {
  id: text('id').primaryKey(),
  groupId: text('group_id').notNull().references(() => kixikilaGroups.id),
  roundNumber: integer('round_number').notNull(),
  receiverMemberId: text('receiver_member_id').notNull().references(() => kixikilaMembers.id),
  dueDate: integer('due_date', { mode: 'timestamp' }).notNull(),
  status: text('status', { enum: ['aberta', 'concluida'] }).notNull().default('aberta'),

  createdAt: integer('created_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
});

// Registo de quem já contribuiu nesta ronda — controlo simples de check.
export const kixikilaContributions = sqliteTable('kixikila_contributions', {
  id: text('id').primaryKey(),
  roundId: text('round_id').notNull().references(() => kixikilaRounds.id),
  memberId: text('member_id').notNull().references(() => kixikilaMembers.id),
  paid: integer('paid', { mode: 'boolean' }).notNull().default(false),
  paidAt: integer('paid_at', { mode: 'timestamp' }),
});