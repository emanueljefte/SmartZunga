import { db, sqlite } from '@/src/db/client';
import * as schema from '@/src/db/schema';
import { productCategories, syncQueue } from '@/src/db/schema';
import { markSynced } from '@/src/services/auth.service';
import { supabase } from '@/src/services/supabase.client';
import NetInfo from '@react-native-community/netinfo';
import { asc, eq, getTableColumns, getTableName, inArray, type Table } from 'drizzle-orm';
import type { SQLiteTable } from 'drizzle-orm/sqlite-core';

const TABLE_MAP: Record<string, string> = {
  product_categories: 'product_categories',
  products: 'products',
  customers: 'customers',
  invoices: 'invoices',
  invoice_items: 'invoice_items',
  stock_movements: 'stock_movements',
  expenses: 'expenses',
  savings_transactions: 'savings_transactions',
  settings: 'settings',
  debt_payments: 'debt_payments',
  product_suppliers: 'product_suppliers',
  product_ingredients: 'product_ingredients',
  product_addons: 'product_addons',
  customer_credits: 'customer_credits',
  production_batches: 'production_batches',
  batch_ingredients: 'batch_ingredients',
  kixikila_groups: 'kixikila_groups',
  kixikila_members: 'kixikila_members',
  kixikila_rounds: 'kixikila_rounds',
  kixikila_contributions: 'kixikila_contributions',
};

// Mapeamento explícito de camelCase (Local) para snake_case (Remoto/Supabase)
const COLUMN_MAP: Record<string, Record<string, string>> = {
  products: {
    salePrice: 'sale_price',
    costPrice: 'cost_price',
    photoUri: 'photo_uri',
    categoryId: 'category_id',
    kind: 'kind',
    trackStock: 'track_stock',
    groupName: 'group_name',
    derivedFromId: 'derived_from_id',
    yieldRatio: 'yield_ratio',
    purchaseLabel: 'purchase_label',
    howMade: 'how_made',
    purchaseFactor: 'purchase_factor',
    createdAt: 'created_at',
    updatedAt: 'updated_at',
    deletedAt: 'deleted_at',
    syncedAt: 'synced_at',
  },
  product_ingredients: {
    productId: 'product_id',
    ingredientId: 'ingredient_id',
    quantityPerUnit: 'quantity_per_unit',
    createdAt: 'created_at',
  },
  product_addons: {
    productId: 'product_id',
    addonId: 'addon_id',
    createdAt: 'created_at',
  },
  customer_credits: {
    customerId: 'customer_id',
    invoiceId: 'invoice_id',
    createdAt: 'created_at',
    syncedAt: 'synced_at',
  },
  stock_movements: {
    extraCost: 'extra_cost',
    productId: 'product_id',
    relatedInvoiceId: 'related_invoice_id',
    unitCost: 'unit_cost',
    reasonCategory: 'reason_category',
    relatedExpenseId: 'related_expense_id',
    supplierId: 'supplier_id',
    createdAt: 'created_at',
    syncedAt: 'synced_at',
  },
  invoices: {
    customerId: 'customer_id',
    paymentStatus: 'payment_status',
    paidAmount: 'paid_amount',
    totalCost: 'total_cost',
    creditUsed: 'credit_used',
    cashGiven: 'cash_given',
    changeReturned: 'change_returned',
    changeKept: 'change_kept',
    createdAt: 'created_at',
    syncedAt: 'synced_at',
  },
  production_batches: {
    productId: 'product_id',
    suppliesCost: 'supplies_cost',
    extraCost: 'extra_cost',
    salesTotal: 'sales_total',
    startedAt: 'started_at',
    closedAt: 'closed_at',
    syncedAt: 'synced_at',
  },
  batch_ingredients: {
    batchId: 'batch_id',
    ingredientId: 'ingredient_id',
    unitCost: 'unit_cost',
  },
  invoice_items: {
    invoiceId: 'invoice_id',
    productId: 'product_id',
    productName: 'product_name',
    unitPrice: 'unit_price',
    unitCost: 'unit_cost',
  },
  customers: {
    createdAt: 'created_at',
    updatedAt: 'updated_at',
    deletedAt: 'deleted_at',
    syncedAt: 'synced_at',
  },
  debt_payments: {
    invoiceId: 'invoice_id',
    createdAt: 'created_at',
    syncedAt: 'synced_at',
  },
  expenses: {
    createdAt: 'created_at',
    deletedAt: 'deleted_at',
    syncedAt: 'synced_at',
  },
  savings_transactions: {
    createdAt: 'created_at',
    syncedAt: 'synced_at',
  },
  product_suppliers: {
    productId: 'product_id',
    supplierId: 'supplier_id',
    createdAt: 'created_at',
  },
  kixikila_groups: {
    contributionAmount: 'contribution_amount',
    startDate: 'start_date',
    createdAt: 'created_at',
    deletedAt: 'deleted_at',
    syncedAt: 'synced_at',
  },
  kixikila_members: {
    groupId: 'group_id',
    turnOrder: 'turn_order',
    isMe: 'is_me',
    createdAt: 'created_at',
  },
  kixikila_rounds: {
    groupId: 'group_id',
    roundNumber: 'round_number',
    receiverMemberId: 'receiver_member_id',
    dueDate: 'due_date',
    createdAt: 'created_at',
  },
  kixikila_contributions: {
    roundId: 'round_id',
    memberId: 'member_id',
    paidAt: 'paid_at',
  },
  product_categories: {
    isFixed: 'is_fixed',
    createdAt: 'created_at',
  },
};

export type SyncResult = { success: boolean; pushed: number; failed: number; error?: string };

function sanitizePayload(table: string, payload: Record<string, unknown> | null): Record<string, unknown> {
  if (!payload) return {};
  const map = COLUMN_MAP[table] || {};
  const converted: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(payload)) {
    const remoteKey = map[key] || key;
    converted[remoteKey] = value;
  }

  // Salvaguarda específica para produtos sem nome no payload antigo
  if (table === 'products' && !converted['name']) {
    converted['name'] = 'Produto sem nome'; // ou podes ignorar/tratar
  }

  return converted;
}

export async function pushPendingChanges(): Promise<SyncResult> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return { success: false, pushed: 0, failed: 0, error: 'Sem sessão ativa.' };

  const userId = session.user.id;

  // Apanha tanto os 'pending' como os que falharam ('error') para tentar de novo
  const pendingOrFailed = await db
    .select()
    .from(syncQueue)
    .where(inArray(syncQueue.status, ['pending', 'error']))
    .orderBy(asc(syncQueue.createdAt));

  let pushed = 0;
  let failed = 0;

  for (const entry of pendingOrFailed) {
    const remoteTable = TABLE_MAP[entry.entityTable];
    if (!remoteTable) {
      await db.update(syncQueue).set({ status: 'synced' }).where(eq(syncQueue.id, entry.id));
      continue;
    }

    try {
      const rawPayload = entry.payload as Record<string, unknown> | null;
      const sanitized = sanitizePayload(entry.entityTable, rawPayload);
      const payload = { ...sanitized, user_id: userId };

      if (entry.operation === 'delete') {
        const idColumn = entry.entityTable === 'settings' ? 'key' : 'id';
        await supabase.from(remoteTable).delete().eq(idColumn, entry.entityId).eq('user_id', userId).throwOnError();
      } else if (entry.entityTable === 'settings') {
        await supabase.from(remoteTable).upsert({ key: entry.entityId, ...payload }, { onConflict: 'key,user_id' }).throwOnError();
      } else {
        await supabase.from(remoteTable).upsert({ id: entry.entityId, ...payload }).throwOnError();
      }

      // Se tiver sucesso, atualiza para 'synced'
      await db.update(syncQueue).set({ status: 'synced' }).where(eq(syncQueue.id, entry.id));
      pushed++;
    } catch (err) {
      console.log(`Erro ao sincronizar ${entry.entityTable}/${entry.entityId}:`, err);
      // Mantém ou reforça o estado 'error' caso volte a falhar
      await db.update(syncQueue).set({ status: 'error' }).where(eq(syncQueue.id, entry.id));
      failed++;
    }
  }

  if (pushed > 0) {
    await markSynced();
    // Fila só com pendentes: apagar o que já foi sincronizado evita que a
    // tabela cresça sem limite (e abrande o arranque e o sync).
    await db.delete(syncQueue).where(eq(syncQueue.status, 'synced'));
  }
  return { success: failed === 0, pushed, failed };
}

// ---------- RESTAURAR (nuvem -> telemóvel) ----------

// Pais antes dos filhos (faturas antes dos itens, despesas antes dos movimentos de stock...).
const RESTORE_ORDER = [
  'product_categories', 'customers', 'products', 'product_suppliers', 'invoices', 'invoice_items', 'expenses',
  'stock_movements', 'savings_transactions', 'settings', 'debt_payments',
  'product_ingredients', 'product_addons', 'customer_credits',
  'production_batches', 'batch_ingredients',
  'kixikila_groups', 'kixikila_members', 'kixikila_rounds', 'kixikila_contributions',
];

const LOCAL_TABLES = new Map<string, SQLiteTable>();
for (const value of Object.values(schema)) {
  const name = value && typeof value === 'object' ? getTableName(value as Table) : undefined;
  if (name) LOCAL_TABLES.set(name, value as SQLiteTable);
}

async function fetchAllRemote(remoteTable: string, userId: string): Promise<Record<string, unknown>[]> {
  const orderCol = remoteTable === 'settings' ? 'key' : 'id';
  const rows: Record<string, unknown>[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from(remoteTable)
      .select('*')
      .eq('user_id', userId)
      .order(orderCol)
      .range(from, from + 999);
    if (error) throw error;
    rows.push(...((data ?? []) as Record<string, unknown>[]));
    if (!data || data.length < 1000) break;
  }
  return rows;
}

// Converte uma linha da nuvem (snake_case, datas em texto) para o formato local.
function toLocalRow(table: SQLiteTable, remote: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, col] of Object.entries(getTableColumns(table))) {
    let v = remote[col.name];
    if (v === undefined) continue; // coluna que não existe na nuvem: vale o valor por defeito
    if (v !== null && (col.dataType === 'date' || col.columnType === 'SQLiteTimestamp')) {
      v = new Date(v as string);
    }
    out[key] = v;
  }
  return out;
}

export type RestoreResult = {
  success: boolean;
  /** Registos novos trazidos para este telemóvel. */
  restored: number;
  /** Registos que não foi possível gravar. */
  failed: number;
  error?: string;
};

/**
 * Traz da nuvem os dados que ainda não existem neste telemóvel.
 * Só acrescenta: nunca apaga nem substitui o que já está aqui.
 */
export async function pullAllData(): Promise<RestoreResult> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return { success: false, restored: 0, failed: 0, error: 'Sem sessão ativa.' };

  const net = await NetInfo.fetch();
  if (!net.isConnected) return { success: false, restored: 0, failed: 0, error: 'Sem ligação à internet.' };

  const userId = session.user.id;
  const fkBefore = sqlite.getFirstSync<{ foreign_keys: number }>('PRAGMA foreign_keys')?.foreign_keys ?? 0;
  let restored = 0;
  let failed = 0;

  try {
    // Remoto primeiro: se a net falhar a meio, não mexemos em nada local.
    const downloaded: [string, Record<string, unknown>[]][] = [];
    for (const localTable of RESTORE_ORDER) {
      const remoteTable = TABLE_MAP[localTable];
      if (!remoteTable || !LOCAL_TABLES.has(localTable)) continue;
      downloaded.push([localTable, await fetchAllRemote(remoteTable, userId)]);
    }

    // Categorias: as que já existem aqui (mesmo nome) não se duplicam;
    // os produtos restaurados passam a apontar para a categoria local.
    const localCats = await db.select().from(productCategories);
    const byName = new Map(localCats.map((c) => [c.name.trim().toLowerCase(), c.id]));
    const categoryIds = new Set(localCats.map((c) => c.id));
    const catRemap = new Map<string, string>();
    for (const entry of downloaded) {
      if (entry[0] !== 'product_categories') continue;
      entry[1] = entry[1].filter((r) => {
        const localId = byName.get(String(r.name ?? '').trim().toLowerCase());
        if (localId) {
          catRemap.set(r.id as string, localId);
          return false;
        }
        categoryIds.add(r.id as string);
        return true;
      });
    }

    sqlite.execSync('PRAGMA foreign_keys = OFF');
    for (const [localTable, rows] of downloaded) {
      if (rows.length === 0) continue;
      const table = LOCAL_TABLES.get(localTable)!;
      const before = await db.$count(table);

      await db.transaction(async (tx) => {
        for (const remote of rows) {
          try {
            const row = toLocalRow(table, remote);
            // Categoria que não existe aqui: o produto fica sem categoria.
            if (localTable === 'products' && row.categoryId) {
              const mapped = catRemap.get(row.categoryId as string) ?? (row.categoryId as string);
              row.categoryId = categoryIds.has(mapped) ? mapped : null;
            }
            await tx.insert(table).values(row as never).onConflictDoNothing();
          } catch (err) {
            failed++;
            console.log(`Restaurar ${localTable}: registo ignorado`, err);
          }
        }
      });

      const added = (await db.$count(table)) - before;
      restored += added;
      console.log(`Restaurados ${added} de ${rows.length} registos de ${localTable}`);
    }

    await markSynced();
    return { success: failed === 0, restored, failed };
  } catch (err) {
    return { success: false, restored, failed, error: err instanceof Error ? err.message : 'Erro desconhecido' };
  } finally {
    sqlite.execSync(`PRAGMA foreign_keys = ${fkBefore ? 'ON' : 'OFF'}`);
  }
}

export async function runFullSync(): Promise<SyncResult> {
  const net = await NetInfo.fetch();
  if (!net.isConnected) {
    return { success: false, pushed: 0, failed: 0, error: 'Sem ligação à internet.' };
  }
  return pushPendingChanges();
}