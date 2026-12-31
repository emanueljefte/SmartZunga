import { and, eq, inArray, isNull } from 'drizzle-orm';
import type { ExpoSQLiteDatabase } from 'drizzle-orm/expo-sqlite';
import { randomUUID } from 'expo-crypto';
import { productAddons, productIngredients, products } from '../db/schema';
import { enqueueSync } from './sync-queue.helper';

type Db = ExpoSQLiteDatabase<any>;

// Relações entre produtos: complementos (muamba, sal) e receita (insumos).
export class ProductRelationsRepository {
  constructor(private db: Db) { }

  /** Complementos disponíveis para vários produtos principais de uma vez. */
  async getAddonsForProducts(productIds: string[]) {
    if (productIds.length === 0) return [];
    return this.db
      .select({
        productId: productAddons.productId,
        addonId: products.id,
        name: products.name,
        unit: products.unit,
        salePrice: products.salePrice,
        costPrice: products.costPrice,
        trackStock: products.trackStock,
      })
      .from(productAddons)
      .innerJoin(products, eq(products.id, productAddons.addonId))
      .where(and(inArray(productAddons.productId, productIds), isNull(products.deletedAt)));
  }

  async getAddons(productId: string) {
    return this.getAddonsForProducts([productId]);
  }

  async setAddons(productId: string, addonIds: string[]) {
    await this.db.delete(productAddons).where(eq(productAddons.productId, productId));
    for (const addonId of new Set(addonIds)) {
      if (addonId === productId) continue;
      const id = randomUUID();
      await this.db.insert(productAddons).values({ id, productId, addonId });
      await enqueueSync(this.db, 'product_addons', id, 'insert', { id, productId, addonId });
    }
  }

  async setRecipe(productId: string, items: { ingredientId: string; quantityPerUnit: number }[]) {
    await this.db.delete(productIngredients).where(eq(productIngredients.productId, productId));
    for (const it of items) {
      if (it.ingredientId === productId || !(it.quantityPerUnit > 0)) continue;
      const id = randomUUID();
      await this.db.insert(productIngredients).values({ id, productId, ...it });
      await enqueueSync(this.db, 'product_ingredients', id, 'insert', { id, productId, ...it });
    }
  }

  /** Produtos que usam este insumo (para avisar antes de o apagar). */
  /** Produtos que têm este complemento ligado. */
  async getProductsUsingAddon(addonId: string) {
    return this.db
      .select({ id: products.id, name: products.name, groupName: products.groupName })
      .from(productAddons)
      .innerJoin(products, eq(products.id, productAddons.productId))
      .where(and(eq(productAddons.addonId, addonId), isNull(products.deletedAt)));
  }

  async getProductsUsingIngredient(ingredientId: string) {
    return this.db
      .select({ id: products.id, name: products.name })
      .from(productIngredients)
      .innerJoin(products, eq(products.id, productIngredients.productId))
      .where(eq(productIngredients.ingredientId, ingredientId));
  }
}
