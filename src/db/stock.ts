import { sql } from 'drizzle-orm';
import type { ExpoSQLiteDatabase } from 'drizzle-orm/expo-sqlite';
import { stockMovements } from './schema';

// ÚNICA fonte de verdade do cálculo de stock. Todas as telas e repositórios
// usam isto — antes, cada query repetia a fórmula e algumas faziam JOIN duplo
// (movimentos x itens de fatura), multiplicando o stock.
// 'saida' subtrai; 'entrada' e 'ajuste' somam.
export const signedQuantity = sql<number>`CASE WHEN ${stockMovements.type} = 'saida' THEN -${stockMovements.quantity} ELSE ${stockMovements.quantity} END`;

/** Subquery pré-agregada: 1 linha por produto, usa o índice idx_stock_product. */
export function stockSubquery(db: ExpoSQLiteDatabase<any>) {
  return db
    .select({
      productId: stockMovements.productId,
      stock: sql<number>`SUM(${signedQuantity})`.as('stock_total'),
    })
    .from(stockMovements)
    .groupBy(stockMovements.productId)
    .as('stk');
}

/** Evita erros de vírgula flutuante (0.1 + 0.2) a aparecer na tela. */
export function roundQty(n: number): number {
  return Math.round(n * 1000) / 1000;
}
