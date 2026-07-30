import { customers } from "../db/schema"
import { BaseRepository } from "./base.repository"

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
}