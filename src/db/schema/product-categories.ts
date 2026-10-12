import { sql } from 'drizzle-orm';
import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

// isFixed distingue as categorias "de sistema" (semeadas uma vez, iguais
// para todas as zungueiras) das criadas por ela — mas vivem na mesma
// tabela, para o picker e os filtros tratarem as duas da mesma forma.
export const productCategories = sqliteTable('product_categories', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  isFixed: integer('is_fixed', { mode: 'boolean' }).notNull().default(false),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
});