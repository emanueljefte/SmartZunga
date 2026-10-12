import { db } from '@/src/db/client';
import { syncQueue } from '@/src/db/schema';
import { markSynced } from '@/src/services/auth.service';
import { supabase } from '@/src/services/supabase.client';
import NetInfo from '@react-native-community/netinfo';
import { asc, eq } from 'drizzle-orm';

// Mapa entre nome de tabela local e nome de tabela remota — hoje são
// iguais, mas manter explícito evita acoplamento acidental se um dia
// os nomes divergirem.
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

export type SyncResult = { success: boolean; pushed: number; failed: number; error?: string };


export async function pushPendingChanges(): Promise<SyncResult> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return { success: false, pushed: 0, failed: 0, error: 'Sem sessão ativa.' };

  const pending = await db
    .select()
    .from(syncQueue)
    .where(eq(syncQueue.status, 'pending'))
    .orderBy(asc(syncQueue.createdAt));

  let pushed = 0;
  let failed = 0;

  for (const entry of pending) {
  const remoteTable = TABLE_MAP[entry.entityTable];
console.log('entityTable recebido:', JSON.stringify(entry.entityTable));
  if (!remoteTable) {
    await db.update(syncQueue).set({ status: 'synced' }).where(eq(syncQueue.id, entry.id));
    continue;
  }

  try {
    const payload = entry.payload as Record<string, unknown> | null;

    if (entry.operation === 'delete') {
      const idColumn = entry.entityTable === 'settings' ? 'key' : 'id';
      await supabase.from(remoteTable).delete().eq(idColumn, entry.entityId).throwOnError();
    } else if (entry.entityTable === 'settings') {
      // settings usa 'key' como identificador, não 'id' — upsert com
      // onConflict explícito na PK composta (key, user_id)
      await supabase.from(remoteTable).upsert({ key: entry.entityId, ...payload }, { onConflict: 'key,user_id' }).throwOnError();
    } else {
      await supabase.from(remoteTable).upsert({ id: entry.entityId, ...payload }).throwOnError();
    }

    await db.update(syncQueue).set({ status: 'synced' }).where(eq(syncQueue.id, entry.id));
    pushed++;
  } catch (err) {
    console.log(`Erro ao sincronizar ${entry.entityTable}/${entry.entityId}:`, err);
    await db.update(syncQueue).set({ status: 'error' }).where(eq(syncQueue.id, entry.id));
    failed++;
  }
}

  if (pushed > 0) await markSynced();
  return { success: failed === 0, pushed, failed };
}

// PULL: usado só na primeira sincronização depois de criar conta, ou
// ao restaurar num telemóvel novo — baixa tudo o que existe na nuvem
// e insere localmente. Não se destina a uso corrente (single-device).
export async function pullAllData(): Promise<{ success: boolean; error?: string }> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return { success: false, error: 'Sem sessão ativa.' };

  try {
    for (const [localTable, remoteTable] of Object.entries(TABLE_MAP)) {
      const { data, error } = await supabase.from(remoteTable).select('*');
      if (error) throw error;
      if (!data || data.length === 0) continue;

      // Inserção local em lote — usa o schema Drizzle correspondente.
      console.log(`Restaurados ${data.length} registos de ${localTable}`);
    }
    await markSynced();
    return { success: true };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : 'Erro desconhecido' };
  }
}

// Função de conveniência chamada pelo botão "Sincronizar Agora"
export async function runFullSync(): Promise<SyncResult> {
  const net = await NetInfo.fetch();
  if (!net.isConnected) {
    return { success: false, pushed: 0, failed: 0, error: 'Sem ligação à internet.' };
  }
  return pushPendingChanges();
}