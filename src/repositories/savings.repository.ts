import { savingsTransactions } from '@/src/db/schema';
import { desc, sql } from 'drizzle-orm';
import type { ExpoSQLiteDatabase } from 'drizzle-orm/expo-sqlite';
import { randomUUID } from 'expo-crypto';
import { getSettingValue, setSettingValue } from './settings.repository';

const PERCENTAGE_KEY = 'savings_percentage';
const ENABLED_KEY = 'savings_enabled';
const DEFAULT_PERCENTAGE = 10; // % sugerida — baixa o suficiente para não doer no dia a dia

export class SavingsRepository {
  constructor(private db: ExpoSQLiteDatabase<any>) {}

  async getSettings() {
    const [percentage, enabled] = await Promise.all([
      getSettingValue(PERCENTAGE_KEY),
      getSettingValue(ENABLED_KEY),
    ]);
    return {
      percentage: percentage ? Number(percentage) : DEFAULT_PERCENTAGE,
      enabled: enabled === 'true',
    };
  }

  async updateSettings(percentage: number, enabled: boolean) {
    await setSettingValue(PERCENTAGE_KEY, String(percentage));
    await setSettingValue(ENABLED_KEY, String(enabled));
  }

  async getBalance(): Promise<number> {
    const [result] = await this.db
      .select({
        total: sql<number>`
          COALESCE(SUM(
            CASE WHEN ${savingsTransactions.type} = 'levantamento'
              THEN -${savingsTransactions.amount}
              ELSE ${savingsTransactions.amount}
            END
          ), 0)
        `,
      })
      .from(savingsTransactions);

    return result?.total ?? 0;
  }

  async getHistory() {
    return this.db.select().from(savingsTransactions).orderBy(desc(savingsTransactions.createdAt));
  }

  async deposit(amount: number, reason: string, auto = false) {
    if (amount <= 0) return;
    await this.db.insert(savingsTransactions).values({
      id: randomUUID(),
      type: 'deposito',
      amount,
      reason,
      auto,
    });
  }

  async withdraw(amount: number, reason: string) {
    const balance = await this.getBalance();
    if (amount > balance) throw new Error('Saldo insuficiente na poupança');

    await this.db.insert(savingsTransactions).values({
      id: randomUUID(),
      type: 'levantamento',
      amount,
      reason,
      auto: false,
    });
  }

  // Chamado sempre que dinheiro entra de verdade (venda paga ou pagamento
  // de dívida) — nunca sobre venda em caderneta, porque aí ainda não
  // há dinheiro nenhum na mão para reservar.
  async autoDeductFromProfit(profitAmount: number, sourceLabel: string) {
    const settings = await this.getSettings();
    if (!settings.enabled || settings.percentage <= 0 || profitAmount <= 0) return;

    const deduction = profitAmount * (settings.percentage / 100);
    await this.deposit(deduction, `${settings.percentage}% do lucro de ${sourceLabel}`, true);
  }
}