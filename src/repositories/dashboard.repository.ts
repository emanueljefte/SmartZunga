import { and, desc, eq, gte, isNull, sql } from 'drizzle-orm';
import { getCategoryLabel } from '../constants/expense-categories';
import { db } from '../db/client';
import { expenses, invoiceItems, invoices, products } from '../db/schema';
import { stockSubquery } from '../db/stock';
import { InvoiceRepository } from './invoice.repository';

export type RecentTransaction = {
  id: string;
  kind: 'venda' | 'gasto' | 'retirada' | 'entrada';
  label: string;
  amount: number;
  createdAt: Date;
};

const LOW_STOCK_THRESHOLD = 5; // TODO: tornar configurável por produto/definições

function startOfToday(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d
}

export async function getTodaySummary() {
  const [result] = await db
    .select({
      total: sql<number>`COALESCE(SUM(${invoices.total}), 0)`,
      cashReceived: sql<number>`COALESCE(SUM(${invoices.paidAmount}), 0)`,
      count: sql<number>`COUNT(*)`,
    })
    .from(invoices)
    .where(and(gte(invoices.createdAt, startOfToday()), eq(invoices.status, 'emitida')));

  return {
    totalSold: result?.total ?? 0,
    cashReceived: result?.cashReceived ?? 0,
    invoiceCount: result?.count ?? 0,
  };
}

// Produtos com stock baixo (usa a mesma subquery de stock do Estoque).
// Ignora eliminados e produtos de quantidade desconhecida (trackStock = false).
export async function getLowStockProducts() {
  const stk = stockSubquery(db);
  const stockExpr = sql<number>`COALESCE(${stk.stock}, 0)`;

  return db
    .select({ id: products.id, name: products.name, unit: products.unit, stock: stockExpr })
    .from(products)
    .leftJoin(stk, eq(stk.productId, products.id))
    .where(and(isNull(products.deletedAt), eq(products.trackStock, true), sql`${stockExpr} <= ${LOW_STOCK_THRESHOLD}`));
}

// Total pendente de receber — usado no alerta do Início
export async function getTotalReceivable() {
  const invoiceRepo = new InvoiceRepository(db);
  const debts = await invoiceRepo.getDebtsByCustomer();
  return debts.reduce((sum, d) => sum + d.totalOwed, 0);
}

export async function getLastInvoiceItems() {
  const [lastInvoice] = await db.select().from(invoices).orderBy(desc(invoices.number)).limit(1);
  if (!lastInvoice) return null;

  const items = await db.select().from(invoiceItems).where(eq(invoiceItems.invoiceId, lastInvoice.id));
  return { invoiceId: lastInvoice.id, items };
}

export async function getRecentTransactions(limit = 5): Promise<RecentTransaction[]> {
  const [recentInvoices, recentExpenses] = await Promise.all([
    db.select({ id: invoices.id, total: invoices.total, paidAmount: invoices.paidAmount, createdAt: invoices.createdAt, paymentStatus: invoices.paymentStatus })
      .from(invoices).where(and(eq(invoices.status, 'emitida'), gte(invoices.createdAt, startOfToday()))).orderBy(desc(invoices.createdAt)).limit(limit),
    db.select({ id: expenses.id, type: expenses.type, category: expenses.category, amount: expenses.amount, createdAt: expenses.createdAt, description: expenses.description })
      .from(expenses).where(and(isNull(expenses.deletedAt), gte(expenses.createdAt, startOfToday()))).orderBy(desc(expenses.createdAt)).limit(limit),
  ]);

  // Busca os nomes dos produtos de cada fatura, numa query só por fatura
  // (não N+1 severo porque limit já restringe a poucas faturas recentes)
  const invoicesWithProducts = await Promise.all(
    recentInvoices.map(async (i) => {
      const items = await db
        .select({ productName: invoiceItems.productName })
        .from(invoiceItems)
        .where(eq(invoiceItems.invoiceId, i.id));

      const label = items.length === 1
        ? items[0].productName
        : items.length > 1
          ? `${items[0].productName} +${items.length - 1}` // ex: "Tomate +2"
          : 'Venda';

      return { ...i, label };
    })
  );

  const merged: RecentTransaction[] = [
    ...invoicesWithProducts.map((i) => ({
      id: i.id,
      kind: 'venda' as const,
      label: i.paymentStatus === 'caderneta' ? `${i.label} (caderneta)` : i.paymentStatus === 'parcial' ? `${i.label} (parcial)` : i.label,
      amount: i.paidAmount,
      createdAt: i.createdAt,
    })),
    ...recentExpenses.map((e) => ({
      id: e.id,
      kind: e.type === 'retirada_pessoal' ? ('retirada' as const) : e.type === 'extra' ? ('entrada' as const) : ('gasto' as const),
      label: getCategoryLabel(e.type, e.category),
      amount: e.amount,
      createdAt: e.createdAt,
    })),
  ];

  return merged.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()).slice(0, limit);
}