import { and, eq, gte, isNull, sql } from 'drizzle-orm';
import type { ExpoSQLiteDatabase } from 'drizzle-orm/expo-sqlite';
import { randomUUID } from 'expo-crypto';
import { productIngredients, products, stockMovements } from '../db/schema';
import { roundQty, signedQuantity, stockSubquery } from '../db/stock';
import { ExpenseRepository } from './expense.repository';
import { enqueueSync } from './sync-queue.helper';

type Db = ExpoSQLiteDatabase<any>;

type MovementInput = {
  productId: string;
  type: 'entrada' | 'saida' | 'ajuste';
  quantity: number;
  reasonCategory?: string;
  reason?: string;
  relatedInvoiceId?: string;
  unitCost?: number;
  supplierId?: string;
  /** Gastos da compra: entram no custo por unidade e no caixa (separados da mercadoria). */
  extras?: { transport?: number; other?: number };
};

/** Lançada quando uma saída deixaria o stock negativo. */
export class InsufficientStockError extends Error {
  constructor(
    public productName: string,
    public available: number,
    public requested: number,
  ) {
    super(`Stock insuficiente de ${productName}: tens ${available}, pedido ${requested}`);
    this.name = 'InsufficientStockError';
  }
}

export class InventoryRepository {
  constructor(private db: Db) { }

  async getStockOf(productId: string, executor: Db = this.db): Promise<number> {
    const [row] = await executor
      .select({ total: sql<number>`COALESCE(SUM(${signedQuantity}), 0)` })
      .from(stockMovements)
      .where(eq(stockMovements.productId, productId));
    return roundQty(row?.total ?? 0);
  }

  getCurrentStock(productId: string) {
    return this.getStockOf(productId);
  }

  /**
   * Regista um movimento. Regras:
   *  - Quantidade tem de ser > 0.
   *  - Uma 'saida' nunca deixa o stock negativo (exceto produtos com
   *    trackStock = false, ex: bolinho/pipoca, cuja quantidade é desconhecida).
   *  - Compra com custo: gera gasto e atualiza o custo de referência
   *    (insumos usam custo médio ponderado, porque o mesmo insumo é
   *    comprado várias vezes e partilhado entre produtos).
   * `executor` permite correr dentro de uma transação já aberta.
   */
  async addMovement(data: MovementInput, executor: Db = this.db) {
    if (!(data.quantity > 0)) throw new Error('A quantidade tem de ser maior que zero.');

    const [product] = await executor
      .select({ name: products.name, kind: products.kind, trackStock: products.trackStock, costPrice: products.costPrice })
      .from(products)
      .where(eq(products.id, data.productId));

    let currentStock: number | null = null;
    const needsStock = data.type === 'saida' || (data.type === 'entrada' && data.reasonCategory === 'compra');
    if (needsStock) currentStock = await this.getStockOf(data.productId, executor);

    if (data.type === 'saida' && product?.trackStock !== false) {
      const available = currentStock ?? 0;
      if (data.quantity > available + 1e-9) {
        throw new InsufficientStockError(product?.name ?? 'produto', available, data.quantity);
      }
    }

    const { extras, ...movement } = data;
    const id = randomUUID();
    let relatedExpenseId: string | undefined;
    let extraCost = 0;

    if (data.type === 'entrada' && data.reasonCategory === 'compra' && data.unitCost && data.unitCost > 0) {
      const expenseRepo = new ExpenseRepository(executor);
      relatedExpenseId = await expenseRepo.create({
        type: 'gasto',
        category: 'stock',
        description: 'Compra de mercadoria',
        amount: data.quantity * data.unitCost,
      });

      const transport = Math.max(0, extras?.transport ?? 0);
      const other = Math.max(0, extras?.other ?? 0);
      extraCost = transport + other;
      if (transport > 0) {
        await expenseRepo.create({ type: 'gasto', category: 'frete_compra', description: `Transporte da compra de ${product?.name ?? 'produto'}`, amount: transport });
      }
      if (other > 0) {
        await expenseRepo.create({ type: 'gasto', category: 'custo_compra', description: `Outros gastos da compra de ${product?.name ?? 'produto'}`, amount: other });
      }

      // Custo real de cada unidade = mercadoria + gastos da compra, sempre.
      const effectiveUnitCost = data.unitCost + extraCost / data.quantity;
      let newCost = effectiveUnitCost;
      if (product?.kind === 'insumo') {
        const base = Math.max(currentStock ?? 0, 0);
        const oldCost = product.costPrice ?? data.unitCost;
        newCost = (base * oldCost + data.quantity * effectiveUnitCost) / (base + data.quantity);
      }
      await executor.update(products).set({ costPrice: newCost, updatedAt: new Date() }).where(eq(products.id, data.productId));
      await enqueueSync(executor, 'products', data.productId, 'update', { costPrice: newCost });
    }

    const record = { id, ...movement, extraCost, relatedExpenseId };
    await executor.insert(stockMovements).values(record);
    await enqueueSync(executor, 'stock_movements', id, 'insert', record);

    return id;
  }

  /** Receita de um produto: insumos e quanto cada unidade consome. */
  async getRecipe(productId: string, executor: Db = this.db) {
    return executor
      .select({
        id: productIngredients.id,
        ingredientId: productIngredients.ingredientId,
        quantityPerUnit: productIngredients.quantityPerUnit,
        name: products.name,
        unit: products.unit,
        costPrice: products.costPrice,
      })
      .from(productIngredients)
      .innerJoin(products, eq(products.id, productIngredients.ingredientId))
      .where(eq(productIngredients.productId, productId));
  }

  /** Custo estimado de 1 unidade a partir da receita (null se não houver receita). */
  async estimateUnitCost(productId: string): Promise<number | null> {
    const recipe = await this.getRecipe(productId);
    if (recipe.length === 0) return null;
    return recipe.reduce((sum, r) => sum + r.quantityPerUnit * (r.costPrice ?? 0), 0);
  }

  /**
   * Produção: gasta os insumos da receita e (se o produto controla stock)
   * acrescenta as unidades feitas. Se faltar algum insumo, lança
   * InsufficientStockError e NADA é gravado.
   */
  async produce(productId: string, units: number) {
    if (!(units > 0)) throw new Error('Indica quantas unidades fizeste.');

    return this.db.transaction(async (tx) => {
      const executor = tx as unknown as Db;
      const [product] = await executor.select().from(products).where(eq(products.id, productId));
      if (!product) throw new Error('Produto não encontrado');

      const recipe = await this.getRecipe(productId, executor);
      if (recipe.length === 0) throw new Error('Este produto ainda não tem receita.');

      let unitCost = 0;
      for (const r of recipe) {
        await this.addMovement(
          {
            productId: r.ingredientId,
            type: 'saida',
            quantity: roundQty(r.quantityPerUnit * units),
            reasonCategory: 'producao',
            reason: `Produção de ${product.name}`,
            unitCost: r.costPrice ?? undefined,
          },
          executor,
        );
        unitCost += r.quantityPerUnit * (r.costPrice ?? 0);
      }

      if (product.trackStock) {
        await this.addMovement(
          { productId, type: 'entrada', quantity: units, reasonCategory: 'producao', reason: 'Produção', unitCost: unitCost || undefined },
          executor,
        );
      }
      if (unitCost > 0) {
        await executor.update(products).set({ costPrice: unitCost, updatedAt: new Date() }).where(eq(products.id, productId));
        await enqueueSync(executor, 'products', productId, 'update', { costPrice: unitCost });
      }
      return { unitCost };
    });
  }

  /** Transformação (crua -> frita): tira do produto de origem e põe no derivado. */
  async transform(derivedId: string, sourceQuantity: number) {
    if (!(sourceQuantity > 0)) throw new Error('Indica a quantidade a transformar.');

    return this.db.transaction(async (tx) => {
      const executor = tx as unknown as Db;
      const [derived] = await executor.select().from(products).where(eq(products.id, derivedId));
      if (!derived?.derivedFromId) throw new Error('Este produto não tem origem definida.');
      const [source] = await executor.select().from(products).where(eq(products.id, derived.derivedFromId));
      if (!source) throw new Error('Produto de origem não encontrado.');

      await this.addMovement(
        { productId: source.id, type: 'saida', quantity: sourceQuantity, reasonCategory: 'transformacao', reason: `Transformado em ${derived.name}` },
        executor,
      );

      const ratio = derived.yieldRatio > 0 ? derived.yieldRatio : 1;
      const produced = roundQty(sourceQuantity * ratio);
      const unitCost = source.costPrice ? source.costPrice / ratio : undefined;

      if (derived.trackStock) {
        await this.addMovement(
          { productId: derived.id, type: 'entrada', quantity: produced, reasonCategory: 'transformacao', reason: `Feito a partir de ${source.name}`, unitCost },
          executor,
        );
      }
      if (unitCost) {
        await executor.update(products).set({ costPrice: unitCost, updatedAt: new Date() }).where(eq(products.id, derived.id));
        await enqueueSync(executor, 'products', derived.id, 'update', { costPrice: unitCost });
      }
      return { produced };
    });
  }

  async getMovementsByProduct(productId: string) {
    return this.db.select().from(stockMovements).where(eq(stockMovements.productId, productId));
  }

  /**
   * Produtos a acabar nos próximos ~3 dias, pela média de saída dos últimos
   * 14 dias. Ignora produtos eliminados e os que não controlam stock.
   */
  async getProductsNeedingRestock() {
    const fourteenDaysAgo = new Date();
    fourteenDaysAgo.setDate(fourteenDaysAgo.getDate() - 14);

    const stk = stockSubquery(this.db);
    const out = this.db
      .select({
        productId: stockMovements.productId,
        qty: sql<number>`SUM(${stockMovements.quantity})`.as('out_qty'),
      })
      .from(stockMovements)
      .where(and(eq(stockMovements.type, 'saida'), gte(stockMovements.createdAt, fourteenDaysAgo)))
      .groupBy(stockMovements.productId)
      .as('outs');

    const rows = await this.db
      .select({
        id: products.id,
        name: products.name,
        unit: products.unit,
        currentStock: sql<number>`COALESCE(${stk.stock}, 0)`,
        dailyAvgOut: sql<number>`COALESCE(${out.qty}, 0) / 14.0`,
      })
      .from(products)
      .leftJoin(stk, eq(stk.productId, products.id))
      .leftJoin(out, eq(out.productId, products.id))
      .where(and(isNull(products.deletedAt), eq(products.trackStock, true)));

    return rows
      .filter((r) => r.dailyAvgOut > 0)
      .map((r) => ({ ...r, daysLeft: r.currentStock / r.dailyAvgOut }))
      .filter((r) => r.daysLeft <= 3)
      .sort((a, b) => a.daysLeft - b.daysLeft);
  }
}
