import { eq } from 'drizzle-orm';
import { ExpoSQLiteDatabase } from 'drizzle-orm/expo-sqlite';
import { randomUUID } from 'expo-crypto';
import { productCategories } from './schema';

const FIXED_CATEGORIES = ['Alimentação', 'Bebidas', 'Higiene', 'Vestuário', 'Utensílios domésticos', 'Outro'];

export async function seedFixedCategories(db: ExpoSQLiteDatabase<any>) {
  for (const name of FIXED_CATEGORIES) {
    const [existing] = await db.select().from(productCategories).where(eq(productCategories.name, name));
    if (!existing) {
      await db.insert(productCategories).values({ id: randomUUID(), name, isFixed: true });
    }
  }
}