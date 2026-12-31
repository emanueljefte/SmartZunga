import { db } from '@/src/db/client';
import { productCategories } from '@/src/db/schema';
import { asc } from 'drizzle-orm';
import { randomUUID } from 'expo-crypto';
import { enqueueSync } from './sync-queue.helper';

export async function getAllCategories() {
  return db.select().from(productCategories).orderBy(asc(productCategories.isFixed), asc(productCategories.name));
}

export async function createCustomCategory(name: string): Promise<string> {
  const id = randomUUID();
  const clean = name.trim();
  await db.insert(productCategories).values({ id, name: clean, isFixed: false });
  await enqueueSync(db, 'product_categories', id, 'insert', { id, name: clean, isFixed: false, createdAt: new Date() });
  return id;
}