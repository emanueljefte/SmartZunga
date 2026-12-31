import migrations from '@/drizzle/migrations';
import { drizzle, type ExpoSQLiteDatabase } from 'drizzle-orm/expo-sqlite';
import { migrate } from 'drizzle-orm/expo-sqlite/migrator';
import { openDatabaseSync } from 'expo-sqlite';
import * as schema from './schema/index';
import { seedFixedCategories } from './seed-categories';

const DB_NAME = 'zungueira.db';
let isReady = false;
const readyListeners: (() => void)[] = [];

export const sqlite = openDatabaseSync(DB_NAME, { enableChangeListener: true });

// WAL: leituras não bloqueiam escritas (lista a carregar enquanto se emite fatura).
sqlite.execSync('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL;');

export const db: ExpoSQLiteDatabase<typeof schema> = drizzle(sqlite, { schema });

export async function initDatabase(): Promise<void> {
  await migrate(db, migrations);
  await seedFixedCategories(db);
  isReady = true;
  readyListeners.forEach((fn) => fn());
  readyListeners.length = 0;
}

export function waitForDatabase(): Promise<void> {
  if (isReady) return Promise.resolve();
  return new Promise((resolve) => readyListeners.push(resolve));
}