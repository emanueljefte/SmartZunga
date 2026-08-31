import { db } from '@/src/db/client';
import { expenses, invoiceItems, invoices } from '@/src/db/schema/index';
import { and, eq, gte, lt, sql } from 'drizzle-orm';

export type Period = 'hoje' | 'semana' | 'mes';

function getPeriodStart(period: Period): Date {
  const d = new Date();
  if (period === 'hoje') {
    d.setHours(0, 0, 0, 0);
  } else if (period === 'semana') {
    d.setDate(d.getDate() - 7);
  } else {
    d.setMonth(d.getMonth() - 1);
  }
  return d;
}

export async function getSalesSummary(period: Period) {
  const start = getPeriodStart(period);

  const [result] = await db
    .select({
      total: sql<number>`COALESCE(SUM(${invoices.total}), 0)`,
      count: sql<number>`COUNT(*)`,
      avgTicket: sql<number>`COALESCE(AVG(${invoices.total}), 0)`,
    })
    .from(invoices)
    .where(gte(invoices.createdAt, start));

  return {
    totalSold: result?.total ?? 0,
    invoiceCount: result?.count ?? 0,
    avgTicket: result?.avgTicket ?? 0,
  };
}

// Top produtos vendidos no período — soma quantidade e valor por productId,
// junta com invoices só para filtrar pela data (invoiceItems não tem createdAt próprio).
export async function getTopProducts(period: Period, limit = 5) {
  const start = getPeriodStart(period);

  return db
    .select({
      productId: invoiceItems.productId,
      name: invoiceItems.productName,
      totalQuantity: sql<number>`SUM(${invoiceItems.quantity})`,
      totalRevenue: sql<number>`SUM(${invoiceItems.subtotal})`,
    })
    .from(invoiceItems)
    .innerJoin(invoices, eq(invoices.id, invoiceItems.invoiceId))
    .where(gte(invoices.createdAt, start))
    .groupBy(invoiceItems.productId)
    .orderBy(sql`SUM(${invoiceItems.subtotal}) DESC`)
    .limit(limit);
}

// Vendas por dia, para o gráfico de barras — últimos 7 dias fixos,
// independente do "period" selecionado (o gráfico é sempre semanal).
export async function getSalesByDay() {
  const sevenDaysAgo = getPeriodStart('semana');

  const rows = await db
    .select({
      day: sql<string>`date(${invoices.createdAt}, 'unixepoch')`,
      total: sql<number>`SUM(${invoices.total})`,
    })
    .from(invoices)
    .where(gte(invoices.createdAt, sevenDaysAgo))
    .groupBy(sql`date(${invoices.createdAt}, 'unixepoch')`);

  return rows;
}

export async function getExpensesSummary(period: Period) {
  const start = getPeriodStart(period);

  const [result] = await db
    .select({
      totalGastos: sql<number>`COALESCE(SUM(CASE WHEN ${expenses.type} = 'gasto' THEN ${expenses.amount} ELSE 0 END), 0)`,
      totalExtra: sql<number>`COALESCE(SUM(CASE WHEN ${expenses.type} = 'extra' THEN ${expenses.amount} ELSE 0 END), 0)`,
      totalRetiradas: sql<number>`COALESCE(SUM(CASE WHEN ${expenses.type} = 'retirada_pessoal' THEN ${expenses.amount} ELSE 0 END), 0)`,
    })
    .from(expenses)
    .where(gte(expenses.createdAt, start));

  return {
    totalGastos: result?.totalGastos ?? 0,
    totalExtra: result?.totalExtra ?? 0,
    totalRetiradas: result?.totalRetiradas ?? 0,
  };
}

export async function getCashReceived(period: Period) {
  const start = getPeriodStart(period);

  const [result] = await db
    .select({
      total: sql<number>`COALESCE(SUM(${invoices.paidAmount}), 0)`,
    })
    .from(invoices)
    .where(gte(invoices.createdAt, start));

  return result?.total ?? 0;
}

export async function getCostOfGoodsReceived(period: Period) {
  const start = getPeriodStart(period);
  const rows = await db
    .select({ total: invoices.total, totalCost: invoices.totalCost, paidAmount: invoices.paidAmount })
    .from(invoices)
    .where(gte(invoices.createdAt, start));

  return rows.reduce((sum, inv) => {
    if (inv.total <= 0) return sum;
    const proportion = inv.paidAmount / inv.total;
    return sum + inv.totalCost * proportion;
  }, 0);
}

export async function getNetProfit(period: Period) {
  const [cashReceived, costOfGoods, exp] = await Promise.all([
    getCashReceived(period),
    getCostOfGoodsReceived(period),
    getExpensesSummary(period),
  ]);

  return {
    cashReceived,
    costOfGoods,
    totalGastos: exp.totalGastos,
    totalExtra: exp.totalExtra,
    netProfit: cashReceived - costOfGoods - exp.totalGastos + exp.totalExtra,
  };
}

// NOVO — capital de giro: quanto dinheiro ainda está "dentro do negócio",
// disponível para repor stock, versus o que já saiu para uso pessoal.
export async function getWorkingCapital(period: Period) {
  const profit = await getNetProfit(period);
  const exp = await getExpensesSummary(period);

  return {
    ...profit,
    totalRetiradas: exp.totalRetiradas,
    workingCapital: profit.netProfit - exp.totalRetiradas,
  };
}

export async function getExpensesByCategory(period: Period) {
  const start = getPeriodStart(period);

  return db
    .select({
      category: expenses.category,
      total: sql<number>`SUM(${expenses.amount})`,
    })
    .from(expenses)
    .where(and(eq(expenses.type, 'gasto'), gte(expenses.createdAt, start)))
    .groupBy(expenses.category)
    .orderBy(sql`SUM(${expenses.amount}) DESC`);
}

function getPreviousPeriodRange(period: Period): { start: Date; end: Date } {
  const now = new Date();
  const end = getPeriodStart(period); // início do período atual = fim do período anterior

  const start = new Date(end);
  if (period === 'hoje') start.setDate(start.getDate() - 1);
  else if (period === 'semana') start.setDate(start.getDate() - 7);
  else start.setMonth(start.getMonth() - 1);

  return { start, end };
}

export async function getGrowthPercentage(period: Period): Promise<number> {
  const current = await getCashReceived(period);
  const { start, end } = getPreviousPeriodRange(period);

  const [result] = await db
    .select({ total: sql<number>`COALESCE(SUM(${invoices.paidAmount}), 0)` })
    .from(invoices)
    .where(and(gte(invoices.createdAt, start), lt(invoices.createdAt, end)));

  const previous = result?.total ?? 0;
  if (previous === 0) return current > 0 ? 100 : 0; // evita divisão por zero
  return Math.round(((current - previous) / previous) * 100);
}