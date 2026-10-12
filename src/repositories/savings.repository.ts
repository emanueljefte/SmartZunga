import { savingsTransactions } from '@/src/db/schema';
import { desc, sql } from 'drizzle-orm';
import type { ExpoSQLiteDatabase } from 'drizzle-orm/expo-sqlite';
import { randomUUID } from 'expo-crypto';
import { calculateDeductionAmount, shouldDeductSavings } from '../domain/savings-deduction';
import { getSettingValue, setSettingValue } from './settings.repository';

const PERCENTAGE_KEY = 'savings_percentage';
const ENABLED_KEY = 'savings_enabled';
const DEFAULT_PERCENTAGE = 10; // % sugerida — baixa o suficiente para não doer no dia a dia
const GOAL_TITLE_KEY = 'savings_goal_title';
const GOAL_AMOUNT_KEY = 'savings_goal_amount';

export class SavingsRepository {
  constructor(private db: ExpoSQLiteDatabase<any>) { }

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

  async getGoal(): Promise<{ title: string | null; targetAmount: number | null }> {
    const [title, amount] = await Promise.all([
      getSettingValue(GOAL_TITLE_KEY),
      getSettingValue(GOAL_AMOUNT_KEY),
    ]);
    return { title, targetAmount: amount ? Number(amount) : null };
  }

  async setGoal(title: string, targetAmount: number) {
    await setSettingValue(GOAL_TITLE_KEY, title);
    await setSettingValue(GOAL_AMOUNT_KEY, String(targetAmount));
  }

  // Percentagem calculada sempre a partir do saldo real (getBalance), nunca
  // guardada — se ela levantar dinheiro da poupança, a barra reflete na hora.
  async getGoalProgress() {
    const [goal, balance] = await Promise.all([this.getGoal(), this.getBalance()]);
    if (!goal.targetAmount || goal.targetAmount <= 0) return null;

    return {
      title: goal.title ?? 'Meta de poupança',
      targetAmount: goal.targetAmount,
      currentAmount: balance,
      percentage: Math.min(100, Math.round((balance / goal.targetAmount) * 100)),
    };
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
    if (!shouldDeductSavings(settings.enabled, settings.percentage, profitAmount)) return;

    const goal = await this.getGoal();
    if (goal.targetAmount) {
      const currentBalance = await this.getBalance();
      if (currentBalance >= goal.targetAmount) return; 
    }

    const deduction = calculateDeductionAmount(settings.percentage, profitAmount);
    await this.deposit(deduction, `${settings.percentage}% do lucro de ${sourceLabel}`, true);
  }

}
