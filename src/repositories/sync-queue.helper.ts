import type { ExpoSQLiteDatabase } from 'drizzle-orm/expo-sqlite'
import { randomUUID } from 'expo-crypto'
import { syncQueue } from '../db/schema'

type Operation = 'insert' | 'update' | 'delete'

export async function enqueueSync(
    db: ExpoSQLiteDatabase<any>,
    entityTable: string,
    entityId: string,
    operation: Operation,
    payload?: Record<string, unknown>
) {
    await db.insert(syncQueue).values({
        id: randomUUID(),
        entityTable,
        entityId,
        operation,
        payload: payload ?? null,
        status: 'pending'

    })
}