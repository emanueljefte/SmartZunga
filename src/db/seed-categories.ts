import { eq } from 'drizzle-orm';
import { ExpoSQLiteDatabase } from 'drizzle-orm/expo-sqlite';
import { randomUUID } from 'expo-crypto';
import { enqueueSync } from '../repositories/sync-queue.helper';
import { productCategories, settings } from './schema';

const FIXED_CATEGORIES = ['Alimentação', 'Bebidas', 'Higiene', 'Vestuário', 'Utensílios domésticos', 'Outro'];
const BACKFILL_KEY = 'categories_sync_queued_v1';

export async function seedFixedCategories(db: ExpoSQLiteDatabase<any>) {
  for (const name of FIXED_CATEGORIES) {
    const [existing] = await db.select().from(productCategories).where(eq(productCategories.name, name));
    if (!existing) {
      await db.insert(productCategories).values({ id: randomUUID(), name, isFixed: true });
    }
  }

  // Uma única vez: pôr todas as categorias (as que já existiam também) na fila de sincronização.
  const [done] = await db.select().from(settings).where(eq(settings.key, BACKFILL_KEY));
  if (!done) {
    const all = await db.select().from(productCategories);
    for (const c of all) {
      await enqueueSync(db, 'product_categories', c.id, 'insert', {
        id: c.id,
        name: c.name,
        isFixed: c.isFixed,
        createdAt: c.createdAt,
      });
    }
    await db.insert(settings).values({ key: BACKFILL_KEY, value: '1' }).onConflictDoNothing();
  }
}