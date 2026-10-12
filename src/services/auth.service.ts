import { supabase } from './supabase.client';
import { getSettingValue, setSettingValue } from '@/src/repositories/settings.repository';
import { syncQueue } from '@/src/db/schema';
import { db } from '@/src/db/client';
import { eq } from 'drizzle-orm';
import { sql } from 'drizzle-orm';

export type AuthState = {
  hasAccount: boolean;
  name: string | null;
  phone: string | null;
  lastSyncedAt: string | null;
  pendingChanges: number;
};

function phoneToSyntheticEmail(phone: string): string {
  return `${phone.replace(/\D/g, '')}@smartzunga.app`;
}

export async function getAuthState(): Promise<AuthState> {
  const { data: { session } } = await supabase.auth.getSession();
  const lastSyncedAt = await getSettingValue('last_synced_at');

  const [pending] = await db
    .select({ count: sql<number>`COUNT(*)` })
    .from(syncQueue)
    .where(eq(syncQueue.status, 'pending'));

  return {
    hasAccount: !!session,
    name: session?.user.user_metadata?.name ?? null,
    phone: session?.user.user_metadata?.phone ?? null,
    lastSyncedAt,
    pendingChanges: pending?.count ?? 0,
  };
}

export async function registerAccount(data: { name: string; phone: string; pin: string }): Promise<void> {
  if (data.pin.length < 6) throw new Error('O PIN da conta precisa de 6 dígitos.');

  const { error } = await supabase.auth.signUp({
    email: phoneToSyntheticEmail(data.phone),
    password: data.pin,
    options: { data: { name: data.name, phone: data.phone } },
  });

  if (error) throw error;
}

export async function loginAccount(phone: string, pin: string): Promise<void> {
  const { error } = await supabase.auth.signInWithPassword({
    email: phoneToSyntheticEmail(phone),
    password: pin,
  });

  if (error) throw new Error('Telefone ou PIN incorretos.');
}

export async function logoutAccount(): Promise<void> {
  await supabase.auth.signOut();
}

export async function markSynced(): Promise<void> {
  await setSettingValue('last_synced_at', new Date().toISOString());
}