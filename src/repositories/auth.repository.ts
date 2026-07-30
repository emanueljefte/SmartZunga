// Camada fina sobre o estado de autenticação local — a lógica real do
// Supabase Auth entra aqui quando fizermos o sync engine. Por agora,
// só guarda o essencial em settings (email + flag "tem conta").

import { db } from '@/src/db/client';
import { settings } from '@/src/db/schema/index';
import { eq } from 'drizzle-orm';
import { getSettingValue } from './settings.repository';

export type AuthState = { hasAccount: boolean; email: string | null };

export async function getAuthState(): Promise<AuthState> {
  const email = await getSettingValue('account_email');
  return { hasAccount: !!email, email };
}

// Placeholder — troca o corpo por supabase.auth.signUp() quando ligarmos o backend.
export async function registerAccount(email: string, _password: string): Promise<void> {
  await db
    .insert(settings)
    .values({ key: 'account_email', value: email })
    .onConflictDoUpdate({ target: settings.key, set: { value: email } });
}

// Placeholder — troca por supabase.auth.signInWithPassword().
export async function loginAccount(email: string, _password: string): Promise<void> {
  await db
    .insert(settings)
    .values({ key: 'account_email', value: email })
    .onConflictDoUpdate({ target: settings.key, set: { value: email } });
}

export async function logoutAccount(): Promise<void> {
  await db.delete(settings).where(eq(settings.key, 'account_email'));
}