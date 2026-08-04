import { expenses } from '@/src/db/schema/index';
import { and, desc, gte, isNull } from 'drizzle-orm';
import { BaseRepository } from './base.repository';

type NewExpense = { type: 'gasto' | 'entrada' | 'retirada_pessoal'; category: string; description: string; amount: number };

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
}