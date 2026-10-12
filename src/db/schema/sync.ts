import { sql } from "drizzle-orm";
import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const syncQueue = sqliteTable('sync_queue', {
    id: text('id').primaryKey(),
    entityTable: text('entity_table').notNull(),
    entityId: text('entity_id').notNull(),
    operation: text('operation', {enum: ['insert', 'update', 'delete']}).notNull(),
    payload: text('payload', {mode: 'json'}),
    status: text('status', {enum: ['pending', 'synced', 'error']}).notNull().default('pending'),

    createdAt: integer('created_at', {mode: 'timestamp'}).notNull().default(sql`(unixepoch())`),

})