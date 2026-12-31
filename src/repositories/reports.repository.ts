import { db } from '@/src/db/client';
import { productionBatches, customerCredits, customers, debtPayments, expenses, invoiceItems, invoices, products, savingsTransactions, stockMovements } from '@/src/db/schema/index';
import { stockSubquery } from '@/src/db/stock';
import { and, desc, eq, isNull, sql } from 'drizzle-orm';

export type PeriodType = 'hoje' | 'semana' | 'mes' | 'historico' | 'tudo';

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
  } else if (period === 'tudo') {
    // Desde sempre: usado pelo "Dinheiro do Negócio", que acumula dia após dia.
    startDate = new Date(2000, 0, 1, 0, 0, 0, 0);
    endDate = new Date(2100, 0, 1, 23, 59, 59, 999);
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
    .where(and(buildDateCondition(invoices.createdAt, startDate, endDate), eq(invoices.status, 'emitida')));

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
    .where(and(buildDateCondition(invoices.createdAt, startDate, endDate), eq(invoices.status, 'emitida')))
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
    .where(and(buildDateCondition(invoices.createdAt, startDate, endDate), eq(invoices.status, 'emitida')))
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
      totalOperational: sql<number>`COALESCE(SUM(CASE WHEN ${expenses.type} = 'gasto' AND ${expenses.category} NOT IN ('stock','frete_compra','custo_compra') THEN ${expenses.amount} ELSE 0 END), 0)`,
      totalInventoryPurchases: sql<number>`COALESCE(SUM(CASE WHEN ${expenses.type} = 'gasto' AND ${expenses.category} IN ('stock','frete_compra','custo_compra') THEN ${expenses.amount} ELSE 0 END), 0)`,
      totalExtra: sql<number>`COALESCE(SUM(CASE WHEN ${expenses.type} = 'extra' THEN ${expenses.amount} ELSE 0 END), 0)`,
      totalRetiradas: sql<number>`COALESCE(SUM(CASE WHEN ${expenses.type} = 'retirada_pessoal' THEN ${expenses.amount} ELSE 0 END), 0)`,
    })
    .from(expenses)
    .where(and(buildDateCondition(expenses.createdAt, startDate, endDate), isNull(expenses.deletedAt)));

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
  const [cashReceived, soldCost, businessExpenses, batchCost] = await Promise.all([
    getCashReceived(period, refDate),
    getCostOfGoodsReceived(period, refDate),
    getBusinessExpensesTotal(startDate, endDate), // 👈 Nova função para somar os gastos do negócio
    getBatchCostsTotal(startDate, endDate),
  ]);
  // Levas (pipoca, bolinho): o custo é o que se gastou em insumos e extras na leva.
  const costOfGoods = soldCost + batchCost;

  // 2. Lucro Líquido = (Recebido - Custo dos Produtos) - Despesas do Negócio (ex: Transporte)
  const salesProfit = cashReceived - costOfGoods - businessExpenses;

  return { 
    cashReceived, 
    costOfGoods, 
    soldCost, // custo das unidades vendidas (proporcional ao que já foi pago)
    batchCost, // custo das levas começadas no período
    businessExpenses, 
    salesProfit: salesProfit
  };
}

/** Custo das levas começadas no período (insumos + gás/carvão). */
async function getBatchCostsTotal(startDate: Date, endDate: Date): Promise<number> {
  const [r] = await db
    .select({ total: sql<number>`COALESCE(SUM(${productionBatches.suppliesCost} + ${productionBatches.extraCost}), 0)` })
    .from(productionBatches)
    .where(buildDateCondition(productionBatches.startedAt, startDate, endDate));
  return r?.total ?? 0;
}

/**
 * Despesas OPERACIONAIS do negócio (type = 'gasto', exceto compras de stock).
 * As compras de stock já entram no lucro via custo das mercadorias vendidas;
 * contá-las aqui também descontava o mesmo dinheiro duas vezes.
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
        eq(expenses.type, 'gasto'), // retirada_pessoal não abate no lucro
        sql`${expenses.category} NOT IN ('stock','frete_compra','custo_compra')`,
        isNull(expenses.deletedAt)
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
  // salesProfit já desconta as despesas operacionais — não subtrair outra vez.
  return {
    ...sales,
    totalOperational: exp.totalOperational,
    netProfit: sales.salesProfit,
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

/**
 * Dinheiro recebido por dia (YYYY-MM-DD, hora local) entre duas datas:
 * - sales: o que foi pago no dia da venda (sem os pagamentos posteriores de caderneta)
 * - debts: pagamentos de caderneta, no dia em que foram feitos
 */
export async function getSalesReceivedByDay(startDate: Date, endDate: Date) {
  const dayOf = (col: any) =>
    sql<string>`date(CASE WHEN ${col} > 2000000000 THEN ${col} / 1000 ELSE ${col} END, 'unixepoch', 'localtime')`;

  const paidLater = sql`COALESCE((SELECT SUM(${debtPayments.amount}) FROM ${debtPayments} WHERE ${debtPayments.invoiceId} = ${invoices.id}), 0)`;
  const salesDay = dayOf(invoices.createdAt);
  const debtDay = dayOf(debtPayments.createdAt);

  const [salesRows, debtRows] = await Promise.all([
    db
      .select({
        day: salesDay,
        total: sql<number>`COALESCE(SUM(MAX(0, ${invoices.paidAmount} - ${paidLater})), 0)`,
      })
      .from(invoices)
      .where(and(buildDateCondition(invoices.createdAt, startDate, endDate), eq(invoices.status, 'emitida')))
      .groupBy(salesDay),
    db
      .select({
        day: debtDay,
        total: sql<number>`COALESCE(SUM(${debtPayments.amount}), 0)`,
      })
      .from(debtPayments)
      .innerJoin(invoices, eq(invoices.id, debtPayments.invoiceId))
      .where(and(buildDateCondition(debtPayments.createdAt, startDate, endDate), eq(invoices.status, 'emitida')))
      .groupBy(debtDay),
  ]);

  const map = new Map<string, { day: string; sales: number; debts: number }>();
  const get = (day: string) => {
    if (!map.has(day)) map.set(day, { day, sales: 0, debts: 0 });
    return map.get(day)!;
  };
  for (const r of salesRows) get(r.day).sales = r.total;
  for (const r of debtRows) get(r.day).debts = r.total;
  return [...map.values()];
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
        isNull(expenses.deletedAt),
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

// ───────────────────────── Relatórios adicionais ─────────────────────────

type PeriodArg = PeriodType | ReportFilterOptions;

function range(optionsOrPeriod: PeriodArg, refDateParam?: Date) {
  const { period, refDate } = normalizeParams(optionsOrPeriod, refDateParam);
  return getPeriodRange(period, refDate);
}

/** Faturas emitidas vs anuladas no período. */
export async function getInvoiceCounts(optionsOrPeriod: PeriodArg, refDateParam?: Date) {
  const { startDate, endDate } = range(optionsOrPeriod, refDateParam);
  const [r] = await db
    .select({
      issued: sql<number>`COALESCE(SUM(CASE WHEN ${invoices.status} = 'emitida' THEN 1 ELSE 0 END), 0)`,
      cancelled: sql<number>`COALESCE(SUM(CASE WHEN ${invoices.status} = 'anulada' THEN 1 ELSE 0 END), 0)`,
      cancelledValue: sql<number>`COALESCE(SUM(CASE WHEN ${invoices.status} = 'anulada' THEN ${invoices.total} ELSE 0 END), 0)`,
      paidUpfront: sql<number>`COALESCE(SUM(CASE WHEN ${invoices.status} = 'emitida' AND ${invoices.paymentStatus} = 'pago' THEN 1 ELSE 0 END), 0)`,
      onCaderneta: sql<number>`COALESCE(SUM(CASE WHEN ${invoices.status} = 'emitida' AND ${invoices.paymentStatus} != 'pago' THEN 1 ELSE 0 END), 0)`,
    })
    .from(invoices)
    .where(buildDateCondition(invoices.createdAt, startDate, endDate));
  return {
    issued: r?.issued ?? 0,
    cancelled: r?.cancelled ?? 0,
    cancelledValue: r?.cancelledValue ?? 0,
    paidUpfront: r?.paidUpfront ?? 0,
    onCaderneta: r?.onCaderneta ?? 0,
  };
}

/** Poupança: saldo atual + movimentos do período. */
export async function getSavingsReport(optionsOrPeriod: PeriodArg, refDateParam?: Date) {
  const { startDate, endDate } = range(optionsOrPeriod, refDateParam);
  const [balanceRow] = await db
    .select({
      balance: sql<number>`COALESCE(SUM(CASE WHEN ${savingsTransactions.type} = 'levantamento' THEN -${savingsTransactions.amount} ELSE ${savingsTransactions.amount} END), 0)`,
    })
    .from(savingsTransactions);
  const [p] = await db
    .select({
      deposited: sql<number>`COALESCE(SUM(CASE WHEN ${savingsTransactions.type} = 'deposito' THEN ${savingsTransactions.amount} ELSE 0 END), 0)`,
      depositedAuto: sql<number>`COALESCE(SUM(CASE WHEN ${savingsTransactions.type} = 'deposito' AND ${savingsTransactions.auto} = 1 THEN ${savingsTransactions.amount} ELSE 0 END), 0)`,
      withdrawn: sql<number>`COALESCE(SUM(CASE WHEN ${savingsTransactions.type} = 'levantamento' THEN ${savingsTransactions.amount} ELSE 0 END), 0)`,
      withdrawals: sql<number>`COALESCE(SUM(CASE WHEN ${savingsTransactions.type} = 'levantamento' THEN 1 ELSE 0 END), 0)`,
    })
    .from(savingsTransactions)
    .where(buildDateCondition(savingsTransactions.createdAt, startDate, endDate));
  return {
    balance: balanceRow?.balance ?? 0,
    deposited: p?.deposited ?? 0,
    depositedAuto: p?.depositedAuto ?? 0,
    withdrawn: p?.withdrawn ?? 0,
    withdrawals: p?.withdrawals ?? 0,
  };
}

/** Caderneta: dívida total, devedores, mais antigos e recebimentos do período. */
export async function getCadernetaReport(optionsOrPeriod: PeriodArg, refDateParam?: Date) {
  const { startDate, endDate } = range(optionsOrPeriod, refDateParam);

  const debtors = await db
    .select({
      customerId: invoices.customerId,
      name: customers.name,
      owed: sql<number>`SUM(${invoices.total} - ${invoices.paidAmount})`,
      oldest: sql<number>`MIN(${invoices.createdAt})`,
    })
    .from(invoices)
    .innerJoin(customers, eq(customers.id, invoices.customerId))
    .where(and(eq(invoices.status, 'emitida'), sql`${invoices.paymentStatus} != 'pago'`))
    .groupBy(invoices.customerId)
    .orderBy(sql`MIN(${invoices.createdAt}) ASC`);

  const nowSec = Date.now() / 1000;
  const list = debtors.map((d) => ({
    customerId: d.customerId,
    name: d.name,
    owed: d.owed,
    daysOpen: Math.max(0, Math.floor((nowSec - (d.oldest > 2000000000 ? d.oldest / 1000 : d.oldest)) / 86400)),
  }));

  const [received] = await db
    .select({ total: sql<number>`COALESCE(SUM(${debtPayments.amount}), 0)`, count: sql<number>`COUNT(*)` })
    .from(debtPayments)
    .where(buildDateCondition(debtPayments.createdAt, startDate, endDate));

  const [credit] = await db
    .select({ total: sql<number>`COALESCE(SUM(${customerCredits.amount}), 0)` })
    .from(customerCredits);

  return {
    totalOwed: list.reduce((s, d) => s + d.owed, 0),
    debtorCount: list.length,
    oldestDebtors: list.slice(0, 5),
    receivedInPeriod: received?.total ?? 0,
    paymentsInPeriod: received?.count ?? 0,
    customerCreditHeld: credit?.total ?? 0,
  };
}

/** Fornecedores: quantas reposições fizeste a cada um e quanto gastaste. */
export async function getSupplierReport(optionsOrPeriod: PeriodArg, refDateParam?: Date) {
  const { startDate, endDate } = range(optionsOrPeriod, refDateParam);
  return db
    .select({
      supplierId: stockMovements.supplierId,
      name: sql<string>`COALESCE(${customers.name}, 'Sem fornecedor registado')`,
      restocks: sql<number>`COUNT(*)`,
      spent: sql<number>`COALESCE(SUM(${stockMovements.quantity} * COALESCE(${stockMovements.unitCost}, 0)), 0)`,
      lastDate: sql<number>`MAX(${stockMovements.createdAt})`,
    })
    .from(stockMovements)
    .leftJoin(customers, eq(customers.id, stockMovements.supplierId))
    .where(
      and(
        eq(stockMovements.type, 'entrada'),
        eq(stockMovements.reasonCategory, 'compra'),
        buildDateCondition(stockMovements.createdAt, startDate, endDate)
      )
    )
    .groupBy(stockMovements.supplierId)
    .orderBy(desc(sql`COUNT(*)`));
}

/** Clientes: quem mais compra e quantos clientes ativos no período. */
export async function getCustomerReport(optionsOrPeriod: PeriodArg, refDateParam?: Date) {
  const { startDate, endDate } = range(optionsOrPeriod, refDateParam);
  const top = await db
    .select({
      customerId: invoices.customerId,
      name: customers.name,
      purchases: sql<number>`COUNT(*)`,
      spent: sql<number>`SUM(${invoices.total})`,
    })
    .from(invoices)
    .innerJoin(customers, eq(customers.id, invoices.customerId))
    .where(and(eq(invoices.status, 'emitida'), buildDateCondition(invoices.createdAt, startDate, endDate)))
    .groupBy(invoices.customerId)
    .orderBy(desc(sql`SUM(${invoices.total})`))
    .limit(5);

  const [active] = await db
    .select({ n: sql<number>`COUNT(DISTINCT ${invoices.customerId})` })
    .from(invoices)
    .where(and(eq(invoices.status, 'emitida'), sql`${invoices.customerId} IS NOT NULL`, buildDateCondition(invoices.createdAt, startDate, endDate)));

  // Vendas avulsas (sem cliente): contam nas vendas, mas não são "clientes" porque não há quem identificar.
  const [walkIn] = await db
    .select({ purchases: sql<number>`COUNT(*)`, spent: sql<number>`COALESCE(SUM(${invoices.total}), 0)` })
    .from(invoices)
    .where(and(eq(invoices.status, 'emitida'), sql`${invoices.customerId} IS NULL`, buildDateCondition(invoices.createdAt, startDate, endDate)));

  return { top, activeCustomers: active?.n ?? 0, walkIn: { purchases: walkIn?.purchases ?? 0, spent: walkIn?.spent ?? 0 } };
}

/** Insumos: stock restante, custo médio e uso no período. */
export async function getSuppliesReport(optionsOrPeriod: PeriodArg, refDateParam?: Date) {
  const { startDate, endDate } = range(optionsOrPeriod, refDateParam);
  const stk = stockSubquery(db);

  const used = db
    .select({
      productId: stockMovements.productId,
      qty: sql<number>`SUM(${stockMovements.quantity})`.as('used_qty'),
    })
    .from(stockMovements)
    .where(and(eq(stockMovements.type, 'saida'), buildDateCondition(stockMovements.createdAt, startDate, endDate)))
    .groupBy(stockMovements.productId)
    .as('used');

  const bought = db
    .select({
      productId: stockMovements.productId,
      qty: sql<number>`SUM(${stockMovements.quantity})`.as('bought_qty'),
      spent: sql<number>`SUM(${stockMovements.quantity} * COALESCE(${stockMovements.unitCost}, 0))`.as('bought_spent'),
    })
    .from(stockMovements)
    .where(and(eq(stockMovements.type, 'entrada'), eq(stockMovements.reasonCategory, 'compra'), buildDateCondition(stockMovements.createdAt, startDate, endDate)))
    .groupBy(stockMovements.productId)
    .as('bought');

  return db
    .select({
      id: products.id,
      name: products.name,
      unit: products.unit,
      avgCost: sql<number>`COALESCE(${products.costPrice}, 0)`,
      remaining: sql<number>`COALESCE(${stk.stock}, 0)`,
      usedQty: sql<number>`COALESCE(${used.qty}, 0)`,
      boughtQty: sql<number>`COALESCE(${bought.qty}, 0)`,
      boughtSpent: sql<number>`COALESCE(${bought.spent}, 0)`,
    })
    .from(products)
    .leftJoin(stk, eq(stk.productId, products.id))
    .leftJoin(used, eq(used.productId, products.id))
    .leftJoin(bought, eq(bought.productId, products.id))
    .where(and(isNull(products.deletedAt), eq(products.kind, 'insumo')));
}

/** Levas começadas no período (abertas mostram o resultado até agora). */
export async function getBatchReport(optionsOrPeriod: PeriodType | ReportFilterOptions, refDateParam?: Date) {
  const { period, refDate } = normalizeParams(optionsOrPeriod, refDateParam);
  const { startDate, endDate } = getPeriodRange(period, refDate);
  const { BatchRepository } = await import('./batch.repository');
  const ids = await db
    .select({ id: productionBatches.id })
    .from(productionBatches)
    .where(buildDateCondition(productionBatches.startedAt, startDate, endDate));
  if (ids.length === 0) return [];
  const set = new Set(ids.map((i) => i.id));
  const repo = new BatchRepository(db);
  const [open, closed] = await Promise.all([repo.listOpen(), repo.listClosed(200)]);
  return [...open, ...closed].filter((b) => set.has(b.id)).sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime());
}

/** Caixa (dinheiro que entrou e saiu) — diferente do lucro. */
export async function getCashSummary(optionsOrPeriod: PeriodType | ReportFilterOptions, refDateParam?: Date) {
  const { period, refDate } = normalizeParams(optionsOrPeriod, refDateParam);
  const [cashIn, exp, profit] = await Promise.all([
    getCashReceived(period, refDate),
    getExpensesSummary(period, refDate),
    getSalesProfit(period, refDate),
  ]);
  return {
    cashIn,
    boughtGoods: exp.totalInventoryPurchases,
    businessExpenses: exp.totalOperational,
    withdrawn: exp.totalRetiradas,
    cashLeft: cashIn - exp.totalInventoryPurchases - exp.totalOperational - exp.totalRetiradas,
    profit: profit.salesProfit,
  };
}
