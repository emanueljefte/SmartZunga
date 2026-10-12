import { sql } from 'drizzle-orm'
import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core'

export const customers = sqliteTable('customers', {
    id: text('id').primaryKey(),
    type: text('type', {enum: ['cliente', 'fornecedor']}).notNull(),
    name: text('name').notNull(),
    phone: text('phone'),
    notes: text('notes'),

    createdAt: integer('created_at', {mode: 'timestamp'}).notNull().default(sql`(unixepoch())`),
    updatedAt: integer('updated_at', {mode: 'timestamp'}).notNull().default(sql`(unixepoch())`),
    deletedAt: integer('deleted_at', {mode: 'timestamp'}),
    syncedAt: integer('synced_at', {mode: 'timestamp'}),
})