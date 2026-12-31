import { desc, eq, sql } from 'drizzle-orm';
import type { ExpoSQLiteDatabase } from 'drizzle-orm/expo-sqlite';
import { randomUUID } from 'expo-crypto';
import { customerCredits } from '../db/schema';
import { enqueueSync } from './sync-queue.helper';

type Db = ExpoSQLiteDatabase<any>;

// Troco que o cliente deixou para vir buscar depois (ou usar na próxima compra).
export class CustomerCreditRepository {
  constructor(private db: Db) { }

  async getBalance(customerId: string, executor: Db = this.db): Promise<number> {
    const [row] = await executor
      .select({ total: sql<number>`COALESCE(SUM(${customerCredits.amount}), 0)` })
      .from(customerCredits)
      .where(eq(customerCredits.customerId, customerId));
    return Math.round((row?.total ?? 0) * 100) / 100;
  }

  /** amount > 0: cliente deixou; amount < 0: devolvido/usado. Nunca deixa o saldo ficar negativo. */
  async add(customerId: string, amount: number, reason: string, invoiceId?: string, executor: Db = this.db) {
    if (amount === 0) return;
    if (amount < 0) {
      const balance = await this.getBalance(customerId, executor);
      if (-amount > balance + 1e-9) throw new Error('O crédito do cliente é insuficiente.');
    }
    const id = randomUUID();
    const record = { id, customerId, amount, reason, invoiceId };
    await executor.insert(customerCredits).values(record);
    await enqueueSync(executor, 'customer_credits', id, 'insert', record);
  }

  /** Entrega o troco ao cliente (baixa total ou parcial do crédito). */
  async giveBack(customerId: string, amount: number) {
    await this.add(customerId, -amount, 'Troco entregue ao cliente');
  }

  history(customerId: string) {
    return this.db
      .select()
      .from(customerCredits)
      .where(eq(customerCredits.customerId, customerId))
      .orderBy(desc(customerCredits.createdAt));
  }
}
