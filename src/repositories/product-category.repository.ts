import { db } from '@/src/db/client';
import { productCategories } from '@/src/db/schema';
import { asc } from 'drizzle-orm';
import { randomUUID } from 'expo-crypto';

export async function getAllCategories() {
  return db.select().from(productCategories).orderBy(asc(productCategories.isFixed), asc(productCategories.name));
}

export async function createCustomCategory(name: string): Promise<string> {
  const id = randomUUID();
  await db.insert(productCategories).values({ id, name: name.trim(), isFixed: false });
  return id;
}