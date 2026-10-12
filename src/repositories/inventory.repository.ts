import { eq, sql } from 'drizzle-orm';
import type { ExpoSQLiteDatabase } from 'drizzle-orm/expo-sqlite';
import { randomUUID } from 'expo-crypto';
import { products, stockMovements } from '../db/schema';
import { ExpenseRepository } from './expense.repository';
import { ProductRepository } from './product.repository';
import { enqueueSync } from './sync-queue.helper';

type MovementInput = {
  productId: string;
  type: 'entrada' | 'saida' | 'ajuste';
  quantity: number;
  reasonCategory?: string;
  reason?: string;
  relatedInvoiceId?: string;
  unitCost?: number;
};

export class InventoryRepository {
  constructor(private db: ExpoSQLiteDatabase<any>) { }

  async addMovement(data: MovementInput) {
    const id = randomUUID();
    let relatedExpenseId: string | undefined;

  // Compra de stock com valor informado: gera automaticamente um gasto
  // (aparece em "Gastos do negócio") e atualiza o custo de referência do
  // produto — sem isto, o lucro real e a poupança automática ficam
  // sempre a calcular sobre um custo desatualizado.
  if (data.type === 'entrada' && data.reasonCategory === 'compra' && data.unitCost && data.unitCost > 0) {
    const totalCost = data.quantity * data.unitCost;
    const expenseRepo = new ExpenseRepository(this.db);
    relatedExpenseId = await expenseRepo.create({
      type: 'gasto',
      category: 'stock',
      description: 'Compra de mercadoria',
      amount: totalCost,
    });

    const productRepo = new ProductRepository(this.db);
    await productRepo.update(data.productId, { costPrice: data.unitCost });
  }

  const record = { id, ...data, relatedExpenseId };
  await this.db.insert(stockMovements).values(record);
  await enqueueSync(this.db, 'stock_movements', id, 'insert', record);

  return id;
  }

  async getCurrentStock(productId: string): Promise<number> {
    const result = await this.db
      .select({
        total: sql<number>`
          COALESCE(SUM(
            CASE WHEN ${stockMovements.type} = 'saida'
              THEN -${stockMovements.quantity}
              ELSE ${stockMovements.quantity}
            END
          ), 0)
        `,
      })
      .from(stockMovements)
      .where(eq(stockMovements.productId, productId));

    return result[0]?.total ?? 0;
  }

  async getMovementsByProduct(productId: string) {
    return this.db
      .select()
      .from(stockMovements)
      .where(eq(stockMovements.productId, productId));
  }

  // Calcula média de saída diária dos últimos 14 dias e projeta quantos
  // dias faltam até o stock zerar — mais útil que só "stock <= 5" fixo,
  // porque um produto que vende rápido precisa de aviso mais cedo.
  async getProductsNeedingRestock() {
    const fourteenDaysAgo = new Date();
    fourteenDaysAgo.setDate(fourteenDaysAgo.getDate() - 14);

    const rows = await this.db
      .select({
        id: products.id,
        name: products.name,
        unit: products.unit,
        currentStock: sql<number>`
        COALESCE(SUM(
          CASE WHEN ${stockMovements.type} = 'saida' THEN -${stockMovements.quantity}
               ELSE ${stockMovements.quantity} END
        ), 0)
      `,
        dailyAvgOut: sql<number>`
        COALESCE(SUM(
          CASE WHEN ${stockMovements.type} = 'saida' AND ${stockMovements.createdAt} >= ${fourteenDaysAgo}
               THEN ${stockMovements.quantity} ELSE 0 END
        ), 0) / 14.0
      `,
      })
      .from(products)
      .leftJoin(stockMovements, eq(stockMovements.productId, products.id))
      .groupBy(products.id);

    // Filtra em JS (não em SQL) porque a fórmula "dias restantes" mistura
    // duas agregações já calculadas — mais simples e legível aqui.
    return rows
      .filter((r) => r.dailyAvgOut > 0)
      .map((r) => ({ ...r, daysLeft: r.currentStock / r.dailyAvgOut }))
      .filter((r) => r.daysLeft <= 3) // avisa quando faltam ~3 dias para acabar
      .sort((a, b) => a.daysLeft - b.daysLeft);
  }
}

export async function getProductsWithStock(db: ExpoSQLiteDatabase<any>) {
  return db
    .select({
      id: products.id,
      name: products.name,
      unit: products.unit,
      salePrice: products.salePrice,
      costPrice: products.costPrice,
      photoUri: products.photoUri,
      stock: sql<number>`
        COALESCE(SUM(
          CASE WHEN ${stockMovements.type} = 'saida'
            THEN -${stockMovements.quantity}
            ELSE ${stockMovements.quantity}
          END
        ), 0)
      `,
    })
    .from(products)
    .leftJoin(stockMovements, eq(stockMovements.productId, products.id))
    .groupBy(products.id);
}
