import { db } from '@/src/db/client';
import { expenses, invoiceItems, invoices } from '@/src/db/schema/index';
import { and, eq, sql } from 'drizzle-orm';

export type PeriodType = 'hoje' | 'semana' | 'mes' | 'historico';

export type ReportFilterOptions = {
  period: PeriodType;
  date?: Date;
  selectedDate?: Date;
  startDate?: Date;
  endDate?: Date;
};

export type ReportFilter = {
  type: PeriodType;
  selectedDate?: Date;
};

// Normalizador interno para suportar objeto de opções ({ period, date }) ou parâmetros posicionais (period, refDate)
function normalizeParams(
  param1: PeriodType | ReportFilterOptions,
  param2?: Date
): { period: PeriodType; refDate: Date } {
  if (typeof param1 === 'object' && param1 !== null) {
    const period = param1.period;
    const refDate = param1.date ?? param1.selectedDate ?? new Date();
    return { period, refDate };
  }

  return {
    period: param1,
    refDate: param2 ?? new Date(),
  };
}

// Formata uma data JS para a string 'YYYY-MM-DD' em fuso horário local
function formatDateToLocalISO(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getPeriodRange(period: PeriodType, refDate: Date = new Date()) {
  let startDate = new Date(refDate);
  let endDate = new Date(refDate);

  if (period === 'hoje') {
    startDate.setHours(0, 0, 0, 0);
    endDate.setHours(23, 59, 59, 999);
  } else if (period === 'semana') {
    const day = startDate.getDay();
    const diff = startDate.getDate() - day + (day === 0 ? -6 : 1);
    startDate = new Date(startDate.setDate(diff));
    startDate.setHours(0, 0, 0, 0);

    endDate = new Date(startDate);
    endDate.setDate(endDate.getDate() + 6);
    endDate.setHours(23, 59, 59, 999);
  } else if (period === 'mes' || period === 'historico') {
    startDate = new Date(refDate.getFullYear(), refDate.getMonth(), 1, 0, 0, 0, 0);
    endDate = new Date(refDate.getFullYear(), refDate.getMonth() + 1, 0, 23, 59, 59, 999);
  }

  return { startDate, endDate };
}

// Helper SQL unificado: trata Unix Timestamps em Segundos/Milissegundos e ajusta Fuso Horário Local
function buildDateCondition(column: any, startDate: Date, endDate: Date) {
  const startStr = formatDateToLocalISO(startDate);
  const endStr = formatDateToLocalISO(endDate);

  return sql`date(
    CASE 
      WHEN ${column} > 2000000000 THEN ${column} / 1000 
      ELSE ${column} 
    END, 'unixepoch', 'localtime'
  ) BETWEEN date(${startStr}) AND date(${endStr})`;
}

export function getDateRange(filter: ReportFilter) {
  return getPeriodRange(filter.type, filter.selectedDate);
}

export async function getSalesSummary(
  optionsOrPeriod: PeriodType | ReportFilterOptions,
  refDateParam?: Date
) {
  const { period, refDate } = normalizeParams(optionsOrPeriod, refDateParam);
  const { startDate, endDate } = getPeriodRange(period, refDate);

  const [result] = await db
    .select({
      total: sql<number>`COALESCE(SUM(${invoices.total}), 0)`,
      count: sql<number>`COUNT(*)`,
      avgTicket: sql<number>`COALESCE(AVG(${invoices.total}), 0)`,
    })
    .from(invoices)
    .where(buildDateCondition(invoices.createdAt, startDate, endDate));

  return {
    totalSold: result?.total ?? 0,
    invoiceCount: result?.count ?? 0,
    avgTicket: result?.avgTicket ?? 0,
  };
}

export async function getTopProducts(
  optionsOrPeriod: PeriodType | ReportFilterOptions,
  refDateParam?: Date,
  limit = 5
) {
  const { period, refDate } = normalizeParams(optionsOrPeriod, refDateParam);
  const { startDate, endDate } = getPeriodRange(period, refDate);

  return db
    .select({
      productId: invoiceItems.productId,
      name: invoiceItems.productName,
      totalQuantity: sql<number>`COALESCE(SUM(${invoiceItems.quantity}), 0)`,
      totalRevenue: sql<number>`COALESCE(SUM(${invoiceItems.subtotal}), 0)`,
    })
    .from(invoiceItems)
    .innerJoin(invoices, eq(invoices.id, invoiceItems.invoiceId))
    .where(buildDateCondition(invoices.createdAt, startDate, endDate))
    .groupBy(invoiceItems.productId, invoiceItems.productName)
    .orderBy(sql`SUM(${invoiceItems.subtotal}) DESC`)
    .limit(limit);
}

export async function getSalesByDay(refDate?: Date) {
  const { startDate, endDate } = getPeriodRange('semana', refDate);

  const rows = await db
    .select({
      day: sql<string>`date(CASE WHEN ${invoices.createdAt} > 2000000000 THEN ${invoices.createdAt} / 1000 ELSE ${invoices.createdAt} END, 'unixepoch', 'localtime')`,
      total: sql<number>`COALESCE(SUM(${invoices.total}), 0)`,
    })
    .from(invoices)
    .where(buildDateCondition(invoices.createdAt, startDate, endDate))
    .groupBy(sql`date(CASE WHEN ${invoices.createdAt} > 2000000000 THEN ${invoices.createdAt} / 1000 ELSE ${invoices.createdAt} END, 'unixepoch', 'localtime')`);

  return rows;
}

export async function getExpensesSummary(
  optionsOrPeriod: PeriodType | ReportFilterOptions,
  refDateParam?: Date
) {
  const { period, refDate } = normalizeParams(optionsOrPeriod, refDateParam);
  const { startDate, endDate } = getPeriodRange(period, refDate);

  const [result] = await db
    .select({
      totalOperational: sql<number>`COALESCE(SUM(CASE WHEN ${expenses.type} = 'gasto' AND ${expenses.category} != 'stock' THEN ${expenses.amount} ELSE 0 END), 0)`,
      totalInventoryPurchases: sql<number>`COALESCE(SUM(CASE WHEN ${expenses.type} = 'gasto' AND ${expenses.category} = 'stock' THEN ${expenses.amount} ELSE 0 END), 0)`,
      totalExtra: sql<number>`COALESCE(SUM(CASE WHEN ${expenses.type} = 'extra' THEN ${expenses.amount} ELSE 0 END), 0)`,
      totalRetiradas: sql<number>`COALESCE(SUM(CASE WHEN ${expenses.type} = 'retirada_pessoal' THEN ${expenses.amount} ELSE 0 END), 0)`,
    })
    .from(expenses)
    .where(buildDateCondition(expenses.createdAt, startDate, endDate));

  return {
    totalOperational: result?.totalOperational ?? 0,
    totalInventoryPurchases: result?.totalInventoryPurchases ?? 0,
    totalExtra: result?.totalExtra ?? 0,
    totalRetiradas: result?.totalRetiradas ?? 0,
  };
}

export async function getSalesProfit(
  optionsOrPeriod: PeriodType | ReportFilterOptions,
  refDateParam?: Date
) {
  const { period, refDate } = normalizeParams(optionsOrPeriod, refDateParam);
  const { startDate, endDate } = getPeriodRange(period, refDate);

  // 1. Busca o total recebido, o custo das mercadorias e as despesas do negócio em paralelo
  const [cashReceived, costOfGoods, businessExpenses] = await Promise.all([
    getCashReceived(period, refDate),
    getCostOfGoodsReceived(period, refDate),
    getBusinessExpensesTotal(startDate, endDate), // 👈 Nova função para somar os gastos do negócio
  ]);

  // 2. Lucro Líquido = (Recebido - Custo dos Produtos) - Despesas do Negócio (ex: Transporte)
  const salesProfit = cashReceived - costOfGoods - businessExpenses;

  return { 
    cashReceived, 
    costOfGoods, 
    businessExpenses, 
    salesProfit: salesProfit
  };
}

/**
 * Soma todas as despesas do negócio (type = 'gasto') dentro do período selecionado
 */
async function getBusinessExpensesTotal(startDate: Date, endDate: Date): Promise<number> {
  const [result] = await db
    .select({
      total: sql<number>`COALESCE(SUM(${expenses.amount}), 0)`,
    })
    .from(expenses)
    .where(
      and(
        buildDateCondition(expenses.createdAt, startDate, endDate),
        eq(expenses.type, 'gasto') // 👈 Apenas os gastos do negócio abatem no lucro! Ignora 'retirada_pessoal'
      )
    );

  return result?.total ?? 0;
}

export async function getNetProfit(
  optionsOrPeriod: PeriodType | ReportFilterOptions,
  refDateParam?: Date
) {
  const { period, refDate } = normalizeParams(optionsOrPeriod, refDateParam);
  const [sales, exp] = await Promise.all([
    getSalesProfit(period, refDate),
    getExpensesSummary(period, refDate),
  ]);
  return {
    ...sales,
    totalOperational: exp.totalOperational,
    netProfit: sales.salesProfit - exp.totalOperational,
  };
}

export async function getCashReceived(
  optionsOrPeriod: PeriodType | ReportFilterOptions,
  refDateParam?: Date
) {
  const { period, refDate } = normalizeParams(optionsOrPeriod, refDateParam);
  const { startDate, endDate } = getPeriodRange(period, refDate);

  const [result] = await db
    .select({
      total: sql<number>`COALESCE(SUM(${invoices.paidAmount}), 0)`,
    })
    .from(invoices)
    .where(
      and(
        buildDateCondition(invoices.createdAt, startDate, endDate),
        eq(invoices.status, 'emitida')
      )
    );

  return result?.total ?? 0;
}

export async function getCostOfGoodsReceived(
  optionsOrPeriod: PeriodType | ReportFilterOptions,
  refDateParam?: Date
) {
  const { period, refDate } = normalizeParams(optionsOrPeriod, refDateParam);
  const { startDate, endDate } = getPeriodRange(period, refDate);

  const rows = await db
    .select({ total: invoices.total, totalCost: invoices.totalCost, paidAmount: invoices.paidAmount })
    .from(invoices)
    .where(
      and(
        buildDateCondition(invoices.createdAt, startDate, endDate),
        eq(invoices.status, 'emitida')
      )
    );

  return rows.reduce((sum, inv) => {
    if (inv.total <= 0) return sum;
    const proportion = inv.paidAmount / inv.total;
    return sum + inv.totalCost * proportion;
  }, 0);
}

export async function getWorkingCapital(
  optionsOrPeriod: PeriodType | ReportFilterOptions,
  refDateParam?: Date
) {
  const { period, refDate } = normalizeParams(optionsOrPeriod, refDateParam);
  const [net, exp] = await Promise.all([
    getNetProfit(period, refDate),
    getExpensesSummary(period, refDate),
  ]);
  const workingCapital =
    net.cashReceived +
    exp.totalExtra -
    net.totalOperational -
    exp.totalInventoryPurchases -
    exp.totalRetiradas;

  return {
    ...net,
    totalExtra: exp.totalExtra,
    totalInventoryPurchases: exp.totalInventoryPurchases,
    totalRetiradas: exp.totalRetiradas,
    workingCapital,
  };
}

export async function getExpensesByCategory(
  optionsOrPeriod: PeriodType | ReportFilterOptions,
  refDateParam?: Date
) {
  const { period, refDate } = normalizeParams(optionsOrPeriod, refDateParam);
  const { startDate, endDate } = getPeriodRange(period, refDate);

  return db
    .select({
      category: expenses.category,
      total: sql<number>`COALESCE(SUM(${expenses.amount}), 0)`,
    })
    .from(expenses)
    .where(
      and(
        eq(expenses.type, 'gasto'),
        buildDateCondition(expenses.createdAt, startDate, endDate)
      )
    )
    .groupBy(expenses.category)
    .orderBy(sql`SUM(${expenses.amount}) DESC`);
}

function getPreviousPeriodRange(period: PeriodType, refDate: Date = new Date()): { start: Date; end: Date } {
  const { startDate: currentStart } = getPeriodRange(period, refDate);
  const end = new Date(currentStart);
  end.setMilliseconds(-1);

  const start = new Date(end);
  if (period === 'hoje') {
    start.setDate(start.getDate() - 1);
  } else if (period === 'semana') {
    start.setDate(start.getDate() - 7);
  } else {
    start.setMonth(start.getMonth() - 1);
  }

  return { start, end };
}

export async function getGrowthPercentage(
  optionsOrPeriod: PeriodType | ReportFilterOptions,
  refDateParam?: Date
): Promise<number | null> {
  const { period, refDate } = normalizeParams(optionsOrPeriod, refDateParam);
  const current = await getCashReceived(period, refDate);
  const { start, end } = getPreviousPeriodRange(period, refDate);

  const [result] = await db
    .select({ total: sql<number>`COALESCE(SUM(${invoices.paidAmount}), 0)` })
    .from(invoices)
    .where(
      and(
        buildDateCondition(invoices.createdAt, start, end),
        eq(invoices.status, 'emitida')
      )
    );

  const previous = result?.total ?? 0;

  if (previous < 100) return current > 0 ? null : 0;

  const raw = ((current - previous) / previous) * 100;
  return raw === 0 ? 0 : Math.round(raw);
}