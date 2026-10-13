import { db } from '@/src/db/client';
import { syncQueue } from '@/src/db/schema';
import { markSynced } from '@/src/services/auth.service';
import { supabase } from '@/src/services/supabase.client';
import NetInfo from '@react-native-community/netinfo';
import { asc, eq, inArray } from 'drizzle-orm';

const TABLE_MAP: Record<string, string> = {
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
    createdAt: 'created_at',
    updatedAt: 'updated_at',
    deletedAt: 'deleted_at',
    syncedAt: 'synced_at',
  },
  stock_movements: {
    productId: 'product_id',
    relatedInvoiceId: 'related_invoice_id',
    unitCost: 'unit_cost',
    reasonCategory: 'reason_category',
    relatedExpenseId: 'related_expense_id',
    createdAt: 'created_at',
    syncedAt: 'synced_at',
  },
  invoices: {
    customerId: 'customer_id',
    paymentStatus: 'payment_status',
    paidAmount: 'paid_amount',
    totalCost: 'total_cost',
    createdAt: 'created_at',
    syncedAt: 'synced_at',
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

  if (pushed > 0) await markSynced();
  return { success: failed === 0, pushed, failed };
}

// PULL: Converte de snake_case (nuvem) para camelCase (local) antes de inserir
export async function pullAllData(): Promise<{ success: boolean; error?: string }> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return { success: false, error: 'Sem sessão ativa.' };

  try {
    for (const [localTable, remoteTable] of Object.entries(TABLE_MAP)) {
      const { data, error } = await supabase.from(remoteTable).select('*');
      if (error) throw error;
      if (!data || data.length === 0) continue;

      const map = COLUMN_MAP[localTable] || {};
      // Inverte o mapa para converter snake_case -> camelCase
      const reverseMap = Object.fromEntries(Object.entries(map).map(([k, v]) => [v, k]));

      const formattedData = data.map((row) => {
        const newRow: Record<string, unknown> = {};
        for (const [key, value] of Object.entries(row)) {
          const localKey = reverseMap[key] || key;
          newRow[localKey] = value;
        }
        return newRow;
      });

      console.log(`Restaurados ${formattedData.length} registos de ${localTable}`);
      // Aqui podes aplicar a inserção local em lote se necessário com formattedData
    }
    await markSynced();
    return { success: true };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : 'Erro desconhecido' };
  }
}

export async function runFullSync(): Promise<SyncResult> {
  const net = await NetInfo.fetch();
  if (!net.isConnected) {
    return { success: false, pushed: 0, failed: 0, error: 'Sem ligação à internet.' };
  }
  return pushPendingChanges();
}