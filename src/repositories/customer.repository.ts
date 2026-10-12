import { sql } from "drizzle-orm"
import { customers, invoices } from "../db/schema"
import { BaseRepository } from "./base.repository"
import { InvoiceRepository } from "./invoice.repository"

type NewCustomer = {
    type: 'cliente' | 'fornecedor'
    name: string
    phone?: string
    notes?: string
}

export class CustomerRepository extends BaseRepository<typeof customers> {
    protected table = customers
    protected tableName = 'customers'

    create(data: NewCustomer) {
        return this.insert(data)
    }

    update(id: string, data: Partial<NewCustomer>) {
        return this.patch(id, data)
    }

    async countRegularClients(): Promise<number> {
        const result = await this.db
            .select({ customerId: invoices.customerId, count: sql<number>`COUNT(*)` })
            .from(invoices)
            .where(sql`${invoices.customerId} IS NOT NULL`)
            .groupBy(invoices.customerId)
            .having(sql`COUNT(*) >= 2`);
        return result.length;
    }

    async canDelete(customerId: string): Promise<boolean> {
        const invoiceRepo = new InvoiceRepository(this.db)
        const debts = await invoiceRepo.getDebtsForCustomer(customerId)
        return debts.length === 0;
    }
}