import { expenses } from '@/src/db/schema/index';
import { and, desc, eq, gte, isNull, lte, sql } from 'drizzle-orm';
import { ExpenseType } from '../constants/expense-categories';
import { BaseRepository } from './base.repository';
import { enqueueSync } from './sync-queue.helper';

type NewExpense = { type: 'gasto' | 'extra' | 'retirada_pessoal'; category: string; description?: string; amount: number; };
type UpdateExpense = Partial<NewExpense>;

export class ExpenseRepository extends BaseRepository<typeof expenses> {
  protected table = expenses;
  protected tableName = 'expenses';

  create(data: NewExpense) {
    return this.insert(data);
  }

  async findById(id: string) {
    const [record] = await this.db
      .select()
      .from(expenses)
      .where(and(eq(expenses.id, id), isNull(expenses.deletedAt)));
    return record ?? null;
  }

  async update(id: string, data: UpdateExpense) {
    await this.db
      .update(expenses)
      .set({ ...data, syncedAt: null }) // Marca para ressincronizar se necessário
      .where(eq(expenses.id, id));

    await enqueueSync(this.db, this.tableName, id, 'update', data);
  }

  async delete(id: string) {
    await this.db
      .update(expenses)
      .set({ deletedAt: new Date(), syncedAt: null })
      .where(eq(expenses.id, id));

    await enqueueSync(this.db, this.tableName, id, 'delete', { id });
  }

  async findAll() {
    return this.db.select().from(expenses).where(isNull(expenses.deletedAt)).orderBy(desc(expenses.createdAt));
  }

  async findSince(date: Date) {
    return this.db
      .select()
      .from(expenses)
      .where(and(isNull(expenses.deletedAt), gte(expenses.createdAt, date)))
      .orderBy(desc(expenses.createdAt));
  }

  async getTodayTotalsByCategory(type: ExpenseType): Promise<Record<string, number>> {
    const start = new Date();
    start.setHours(0, 0, 0, 0);

    const rows = await this.db
      .select({ category: expenses.category, total: sql<number>`SUM(${expenses.amount})` })
      .from(expenses)
      .where(and(isNull(expenses.deletedAt), eq(expenses.type, type), gte(expenses.createdAt, start)))
      .groupBy(expenses.category);

    return Object.fromEntries(rows.map((r) => [r.category, r.total]));
  }

  /** Todos os movimentos de hoje (sem limite). */
  async getTodayRecent() {
    const start = new Date();
    start.setHours(0, 0, 0, 0);

    return this.db
      .select()
      .from(expenses)
      .where(and(isNull(expenses.deletedAt), gte(expenses.createdAt, start)))
      .orderBy(desc(expenses.createdAt));
  }

  async getTodayTotalByType(type: ExpenseType): Promise<number> {
    const start = new Date();
    start.setHours(0, 0, 0, 0);

    const [result] = await this.db
      .select({ total: sql<number>`COALESCE(SUM(${expenses.amount}), 0)` })
      .from(expenses)
      .where(and(isNull(expenses.deletedAt), eq(expenses.type, type), gte(expenses.createdAt, start)));

    return result?.total ?? 0;
  }

  async getTodayTotalsByAllOutflowTypes(): Promise<{ negocio: number; casa: number }> {
    const start = new Date();
    start.setHours(0, 0, 0, 0);

    const [result] = await this.db
      .select({
        negocio: sql<number>`COALESCE(SUM(CASE WHEN ${expenses.type} = 'gasto' THEN ${expenses.amount} ELSE 0 END), 0)`,
        casa: sql<number>`COALESCE(SUM(CASE WHEN ${expenses.type} = 'retirada_pessoal' THEN ${expenses.amount} ELSE 0 END), 0)`,
      })
      .from(expenses)
      .where(and(isNull(expenses.deletedAt), gte(expenses.createdAt, start)));

    return { negocio: result?.negocio ?? 0, casa: result?.casa ?? 0 };
  }

  /** Movimentos (gastos, retiradas, entradas extra) entre duas datas, mais recentes primeiro. */
  async getByRange(start: Date, end: Date) {
    return this.db
      .select()
      .from(expenses)
      .where(and(isNull(expenses.deletedAt), gte(expenses.createdAt, start), lte(expenses.createdAt, end)))
      .orderBy(desc(expenses.createdAt))
      .limit(500);
  }
}
