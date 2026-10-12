import { and, eq, isNull } from "drizzle-orm";
import { ExpoSQLiteDatabase } from "drizzle-orm/expo-sqlite";
import { SQLiteTable } from "drizzle-orm/sqlite-core";
import { randomUUID } from "expo-crypto";
import { enqueueSync } from "./sync-queue.helper";

export abstract class BaseRepository < 
TTable extends SQLiteTable & {id: any; updatedAt?: any; deletedAt?: any} > {

    protected abstract table: TTable
    protected abstract tableName: string
    
    constructor(protected db: ExpoSQLiteDatabase<any>) {}

    async findById(id: string) {
        const [row] = await this.db.select().from(this.table).where(and(eq(this.table.id, id), isNull(this.table.deletedAt))).limit(1)
        return row ?? null
    }

    async findAll() {
        return this.db.select().from(this.table).where(isNull(this.table.deletedAt))
    }

    protected async insert(values: Omit<TTable['$inferInsert'], 'id'>) {
        const id = randomUUID()
        const record = {id, ...values} as TTable['$inferInsert']

        await this.db.insert(this.table).values(record)
        await enqueueSync(this.db, this.tableName, id, 'insert', record)

        return id
    }

    protected async patch(id: string, values: Partial<Omit<TTable['$inferInsert'], 'id'>>) {
        const record = {...values, updatedAt: new Date()} as TTable['$inferInsert']

        await this.db.update(this.table).set(record).where(eq(this.table.id, id))
        await enqueueSync(this.db, this.tableName, id, 'update', record)
    }

    async softDelete(id: string) {
        const deletedAt = new Date()

        await this.db.update(this.table).set({deletedAt} as Partial<TTable['$inferInsert']>).where(eq(this.table.id, id))
        await enqueueSync(this.db, this.tableName, id, 'delete', {deletedAt})
    }
} 