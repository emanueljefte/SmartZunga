import { eq } from 'drizzle-orm';
import { db } from '../db/client';
import { settings } from '../db/schema/settings';

const ONBOARDING_KEY = 'onboarding_completed';
const LOW_STOCK_KEY = 'low_stock_threshold';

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