import { db } from '@/src/db/client';
import { InvoiceRepository } from '@/src/repositories/invoice.repository';
import { getSettingValue, setSettingValue } from '@/src/repositories/settings.repository';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { BatchRepository } from '@/src/repositories/batch.repository';
import { InventoryRepository } from '@/src/repositories/inventory.repository';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

const DEBT_THRESHOLD_DAYS = 15;
const CHANNEL_ID = 'default';
const ASKED_KEY = 'notif_permission_asked';

/** Android 8+ precisa de um canal; no Android 13+ o pedido de permissão só aparece depois de existir um. */
export async function setupNotificationChannel() {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: 'SmartZunga',
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 200, 100, 200],
  });
}

export async function hasNotificationPermission(): Promise<boolean> {
  const { status } = await Notifications.getPermissionsAsync();
  return status === 'granted';
}

/** Pede permissão uma única vez (depois a pessoa decide nas definições). */
export async function askPermissionOnce() {
  if ((await getSettingValue(ASKED_KEY)) === 'true') return;
  await setSettingValue(ASKED_KEY, 'true');
  await requestNotificationPermission();
}

// --- Para onde cada notificação leva ---
export function routeForNotificationData(data: any): string | null {
  switch (data?.type) {
    case 'daily_summary': return '/(tabs)/mais/relatorios';
    case 'debt_reminder': return '/(tabs)/mais/caderneta';
    case 'stock_alert': return '/(tabs)/estoque';
    case 'batch_reminder': return data.productId ? `/(tabs)/estoque/produto/${data.productId}` : '/(tabs)/estoque';
    case 'kixikila_reminder': return data.groupId ? `/(tabs)/mais/kixikila/${data.groupId}` : '/(tabs)/mais/kixikila';
    default: return null;
  }
}

let appReady = false;
let pendingRoute: string | null = null;
export function markAppReady() { appReady = true; }
export function isAppReady() { return appReady; }
export function setPendingRoute(r: string | null) { pendingRoute = r; }
export function consumePendingRoute(): string | null { const r = pendingRoute; pendingRoute = null; return r; }

function nextAt(hour: number, minute = 0, minDaysAhead = 0): Date {
  const d = new Date();
  d.setHours(hour, minute, 0, 0);
  d.setDate(d.getDate() + minDaysAhead);
  if (d.getTime() <= Date.now() + 60_000) d.setDate(d.getDate() + 1);
  return d;
}

async function scheduleAt(identifier: string, date: Date, title: string, body: string, data: Record<string, unknown>) {
  await Notifications.scheduleNotificationAsync({
    identifier,
    content: { title, body, data },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date, channelId: CHANNEL_ID },
  });
}

/**
 * Reagenda os lembretes com os dados de AGORA (chamado ao abrir a app e ao
 * mudar uma definição). Antes, o lembrete de dívidas dependia de uma
 * notificação "escondida" que só era tratada com a app aberta.
 */
export async function refreshScheduledNotifications() {
  try {
    if (!(await hasNotificationPermission())) return;
    const settings = await getNotificationSettings();

    await Notifications.cancelScheduledNotificationAsync('debt_check').catch(() => {}); // antigo, escondido

    // Resumo do dia (20:00, todos os dias)
    if (settings.dailySummary) await scheduleDailySummary();

    // Dívidas antigas (19:00)
    await Notifications.cancelScheduledNotificationAsync('debt_reminder_next').catch(() => {});
    if (settings.debtReminder) {
      const stale = await new InvoiceRepository(db).getStaleDebts(DEBT_THRESHOLD_DAYS);
      if (stale.length > 0) {
        const total = stale.reduce((s, d) => s + d.totalOwed, 0);
        const body =
          stale.length === 1
            ? `${stale[0].customerName} deve ${stale[0].totalOwed.toLocaleString('pt-AO')} Kz há mais de ${DEBT_THRESHOLD_DAYS} dias.`
            : `${stale.length} pessoas devem ${total.toLocaleString('pt-AO')} Kz há mais de ${DEBT_THRESHOLD_DAYS} dias.`;
        await scheduleAt('debt_reminder_next', nextAt(19), 'Dívidas antigas na Caderneta', body, { type: 'debt_reminder' });
      }
    }

    // Produtos e insumos a acabar (08:00)
    await Notifications.cancelScheduledNotificationAsync('stock_alert_next').catch(() => {});
    if (settings.stockAlert) {
      const low = await new InventoryRepository(db).getProductsNeedingRestock();
      if (low.length > 0) {
        const names = low.slice(0, 2).map((p) => p.name).join(', ');
        const body = low.length > 2 ? `${names} e mais ${low.length - 2} estão a acabar.` : `${names} ${low.length === 1 ? 'está' : 'estão'} a acabar.`;
        await scheduleAt('stock_alert_next', nextAt(8), 'Estão a acabar', body, { type: 'stock_alert' });
      }
    }

    // Levas abertas: "já acabou?" na manhã do dia seguinte (08:00)
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    for (const n of scheduled) {
      if (n.identifier.startsWith('batch_')) await Notifications.cancelScheduledNotificationAsync(n.identifier).catch(() => {});
    }
    if (settings.batchReminder) {
      const open = await new BatchRepository(db).listOpen();
      const now = Date.now();
      for (const b of open) {
        const start = new Date(b.startedAt);
        start.setHours(8, 0, 0, 0);
        let scheduledAny = false;
        // Lembretes crescentes: dia seguinte, 3.º e 7.º dia.
        for (const offset of [1, 3, 7]) {
          const at = new Date(start.getTime() + offset * 86400000);
          if (at.getTime() <= now) continue;
          const title = offset === 1 ? `A leva de ${b.productName} já acabou?` : `Leva de ${b.productName} aberta há ${offset} dias`;
          const body = offset === 1 ? 'Toca para fechar a leva e ver o lucro.' : 'Se já acabou, fecha-a para veres o lucro certo.';
          await scheduleAt(`batch_${b.id}_${offset}`, at, title, body, { type: 'batch_reminder', productId: b.productId });
          scheduledAny = true;
        }
        if (!scheduledAny) {
          const days = Math.max(1, Math.floor((now - new Date(b.startedAt).getTime()) / 86400000));
          await scheduleAt(`batch_${b.id}_late`, nextAt(8, 0, 0), `Leva de ${b.productName} aberta há ${days}+ dias`, 'Se já acabou, fecha-a para veres o lucro certo.', { type: 'batch_reminder', productId: b.productId });
        }
      }
    }
  } catch (e) {
    console.log('Erro ao reagendar notificações:', e);
  }
}



const DAILY_SUMMARY_KEY = 'notif_daily_summary';
const STOCK_ALERT_KEY = 'notif_stock_alert';
const KIXIKILA_REMINDER_KEY = 'notif_kixikila_reminder';
const DEBT_REMINDER_KEY = 'notif_debt_reminder';
const BATCH_REMINDER_KEY = 'notif_batch_reminder';

export type NotificationSettings = {
  dailySummary: boolean;
  stockAlert: boolean;
  kixikilaReminder: boolean;
  debtReminder: boolean;
  batchReminder: boolean;
};

export async function requestNotificationPermission(): Promise<boolean> {
  const { status } = await Notifications.requestPermissionsAsync();
  return status === 'granted';
}

export async function getNotificationSettings(): Promise<NotificationSettings> {
  const [daily, stock, kixikila, debt, batch] = await Promise.all([
    getSettingValue(DAILY_SUMMARY_KEY),
    getSettingValue(STOCK_ALERT_KEY),
    getSettingValue(KIXIKILA_REMINDER_KEY),
    getSettingValue(DEBT_REMINDER_KEY),
    getSettingValue(BATCH_REMINDER_KEY),
  ]);

  return {
    dailySummary: daily === 'true',
    stockAlert: stock !== 'false',
    kixikilaReminder: kixikila !== 'false',
    debtReminder: debt === 'true',
    batchReminder: batch !== 'false',
  };
}

async function persistSetting(key: keyof NotificationSettings, value: boolean): Promise<void> {
  const keyMap: Record<keyof NotificationSettings, string> = {
    dailySummary: DAILY_SUMMARY_KEY,
    stockAlert: STOCK_ALERT_KEY,
    kixikilaReminder: KIXIKILA_REMINDER_KEY,
    debtReminder: DEBT_REMINDER_KEY,
    batchReminder: BATCH_REMINDER_KEY,
  };
  await setSettingValue(keyMap[key], String(value));
}

// --- Resumo do Dia ---

export async function scheduleDailySummary() {
  await Notifications.scheduleNotificationAsync({
    identifier: 'daily_summary',
    content: { title: 'Resumo do dia', body: 'Toca para ver como foi hoje.', data: { type: 'daily_summary' } },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DAILY,
      hour: 20,
      minute: 0,
      channelId: CHANNEL_ID,
    },
  });
}

export async function buildDailySummaryText(): Promise<string> {
  const { getTodaySummary, getTotalReceivable } = await import('@/src/repositories/dashboard.repository');
  const [summary, receivable] = await Promise.all([getTodaySummary(), getTotalReceivable()]);

  if (summary.invoiceCount === 0) return 'Ainda não registaste vendas hoje.';

  let text = `Vendeste ${summary.cashReceived.toLocaleString('pt-AO')} Kz em ${summary.invoiceCount} ${summary.invoiceCount === 1 ? 'venda' : 'vendas'}.`;
  if (receivable > 0) text += ` Tens ${receivable.toLocaleString('pt-AO')} Kz para receber.`;
  return text;
}

// --- Toggle central — usado pelo ecrã de Definições ---

export async function toggleNotificationSetting(key: keyof NotificationSettings, value: boolean): Promise<boolean> {
  if (value) {
    const granted = await requestNotificationPermission();
    if (!granted) return false; // ecrã mantém o switch desligado se permissão foi negada
  }

  if (key === 'dailySummary') {
    if (value) await scheduleDailySummary();
    else await Notifications.cancelScheduledNotificationAsync('daily_summary');
  }


  // stockAlert e kixikilaReminder não têm agendamento fixo próprio
  // (stockAlert é lido diretamente no dashboard; kixikilaReminder já é
  // agendado por ronda em kixikila.repository.ts, não precisa de toggle central aqui)

  await persistSetting(key, value);
  // Lembretes de dívidas, stock e levas são recalculados com os dados de agora.
  await refreshScheduledNotifications();
  return true;
}