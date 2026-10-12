import { eq } from 'drizzle-orm';
import { db } from '../db/client';
import { settings } from '../db/schema/settings';

const ONBOARDING_KEY = 'onboarding_completed';
const LOW_STOCK_KEY = 'low_stock_threshold';
const ACCOUNT_CREATED_AT_KEY = 'account_created_at';
const PROFILE_PHOTO_KEY = 'profile_photo_uri';

export async function getOnboardingStatus(): Promise<boolean> {
  const [row] = await db.select().from(settings).where(eq(settings.key, ONBOARDING_KEY));
  return row?.value === 'true';
}

export async function completeOnboarding(): Promise<void> {
  await db
    .insert(settings)
    .values({ key: ONBOARDING_KEY, value: 'true' })
    .onConflictDoUpdate({ target: settings.key, set: { value: 'true' } });
}

export async function saveBusinessInfo(businessName: string, ownerName?: string): Promise<void> {
  await db
    .insert(settings)
    .values({ key: 'business_name', value: businessName })
    .onConflictDoUpdate({ target: settings.key, set: { value: businessName } });

  if (ownerName) {
    await db
      .insert(settings)
      .values({ key: 'owner_name', value: ownerName })
      .onConflictDoUpdate({ target: settings.key, set: { value: ownerName } });
  }
}

export async function getSettingValue(key: string): Promise<string | null> {
  const [row] = await db.select().from(settings).where(eq(settings.key, key));
  return row?.value ?? null;
}

export async function getLowStockThreshold(): Promise<number> {
  const value = await getSettingValue(LOW_STOCK_KEY);
  return value ? Number(value) : 5; // 5 = default atual usado no dashboard/estoque
}

export async function setLowStockThreshold(value: number): Promise<void> {
  await db
    .insert(settings)
    .values({ key: LOW_STOCK_KEY, value: String(value) })
    .onConflictDoUpdate({ target: settings.key, set: { value: String(value) } });
}

export async function setSettingValue(key: string, value: string): Promise<void> {
  await db
    .insert(settings)
    .values({ key, value })
    .onConflictDoUpdate({ target: settings.key, set: { value } });
}

export async function getAccountCreatedAt(): Promise<Date | null> {
  const value = await getSettingValue(ACCOUNT_CREATED_AT_KEY);
  return value ? new Date(value) : null;
}

export async function setAccountCreatedAt(date: Date): Promise<void> {
  await setSettingValue(ACCOUNT_CREATED_AT_KEY, date.toISOString());
}

export async function getProfilePhoto(): Promise<string | null> {
  return getSettingValue(PROFILE_PHOTO_KEY);
}

export async function setProfilePhoto(uri: string | null): Promise<void> {
  if (uri) await setSettingValue(PROFILE_PHOTO_KEY, uri);
  else await db.delete(settings).where(eq(settings.key, PROFILE_PHOTO_KEY));
}