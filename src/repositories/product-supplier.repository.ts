import { customers, products, productSuppliers } from '@/src/db/schema/index';
import { and, eq } from 'drizzle-orm';
import type { ExpoSQLiteDatabase } from 'drizzle-orm/expo-sqlite';
import { randomUUID } from 'expo-crypto';

export class ProductSupplierRepository {
  constructor(private db: ExpoSQLiteDatabase<any>) {}

  async link(productId: string, supplierId: string) {
    await this.db.insert(productSuppliers).values({ id: randomUUID(), productId, supplierId });
  }

  async unlink(productId: string, supplierId: string) {
    await this.db
      .delete(productSuppliers)
      .where(and(eq(productSuppliers.productId, productId), eq(productSuppliers.supplierId, supplierId)));
  }

  // Fornecedores de um produto, já com telefone — usado no alerta de estoque baixo.
  async getSuppliersForProduct(productId: string) {
    return this.db
      .select({ id: customers.id, name: customers.name, phone: customers.phone })
      .from(productSuppliers)
      .innerJoin(customers, eq(customers.id, productSuppliers.supplierId))
      .where(eq(productSuppliers.productId, productId));
  }

  // Produtos fornecidos por um fornecedor — usado no ecrã do fornecedor.
  async getProductsForSupplier(supplierId: string) {
    return this.db
      .select({ id: productSuppliers.productId })
      .from(productSuppliers)
      .where(eq(productSuppliers.supplierId, supplierId));
  }

  async getProductsForSupplierDetailed(supplierId: string) {
    return this.db
      .select({ id: products.id, name: products.name, unit: products.unit, photoUri: products.photoUri })
      .from(productSuppliers)
      .innerJoin(products, eq(products.id, productSuppliers.productId))
      .where(eq(productSuppliers.supplierId, supplierId));
  }
}
