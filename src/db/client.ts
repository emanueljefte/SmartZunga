import migrations from '@/drizzle/migrations';
import { drizzle, type ExpoSQLiteDatabase } from 'drizzle-orm/expo-sqlite';
import { migrate } from 'drizzle-orm/expo-sqlite/migrator';
import { openDatabaseSync } from 'expo-sqlite';
import * as schema from './schema/index';

const DB_NAME = 'zungueira.db';

const sqlite = openDatabaseSync(DB_NAME, { enableChangeListener: true });

export const db: ExpoSQLiteDatabase<typeof schema> = drizzle(sqlite, { schema });

export async function initDatabase(): Promise<void> {
  await migrate(db, migrations);
}