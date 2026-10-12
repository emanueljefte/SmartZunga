import { expenses } from '@/src/db/schema/index';
import { and, desc, eq, gte, isNull, sql } from 'drizzle-orm';
import { ExpenseType } from '../constants/expense-categories';
import { BaseRepository } from './base.repository';

type NewExpense = { type: 'gasto' | 'extra' | 'retirada_pessoal'; category: string; description?: string; amount: number; };

export class ExpenseRepository extends BaseRepository<typeof expenses> {
  protected table = expenses;
  protected tableName = 'expenses';

  create(data: NewExpense) {
    return this.insert(data);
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
      .where(and(eq(expenses.type, type), gte(expenses.createdAt, start)))
      .groupBy(expenses.category);

    return Object.fromEntries(rows.map((r) => [r.category, r.total]));
  }

  async getTodayRecent(limit = 6) {
    const start = new Date();
    start.setHours(0, 0, 0, 0);

    return this.db
      .select()
      .from(expenses)
      .where(and(isNull(expenses.deletedAt), gte(expenses.createdAt, start)))
      .orderBy(desc(expenses.createdAt))
      .limit(limit);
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
}