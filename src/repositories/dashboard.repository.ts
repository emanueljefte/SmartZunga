// repositories/dashboard.repository.ts
import { desc, eq, gte, sql } from 'drizzle-orm';
import { db } from '../db/client';
import { invoiceItems, invoices, products, stockMovements } from '../db/schema';
import { InvoiceRepository } from './invoice.repository';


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
      count: sql<number>`COUNT(*)`,
    })
    .from(invoices)
    .where(gte(invoices.createdAt, startOfToday()));

  return { totalSold: result?.total ?? 0, invoiceCount: result?.count ?? 0 };
}

// Stock atual por produto = mesma lógica do InventoryRepository,
// mas agregada para todos os produtos de uma vez (evita N queries no dashboard).

export async function getLowStockProducts() {
  const stockExpr = sql<number>`
    COALESCE(SUM(
      CASE WHEN ${stockMovements.type} = 'saida'
        THEN -${stockMovements.quantity}
        ELSE ${stockMovements.quantity}
      END
    ), 0)
  `;

  const rows = await db
    .select({
      id: products.id,
      name: products.name,
      unit: products.unit,
      stock: stockExpr,
    })
    .from(products)
    .leftJoin(stockMovements, eq(stockMovements.productId, products.id))
    .groupBy(products.id)
    .having(sql`${stockExpr} <= ${LOW_STOCK_THRESHOLD}`);

  return rows;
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