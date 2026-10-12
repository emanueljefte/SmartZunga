import { db } from '@/src/db/client';
import { InvoiceRepository } from '@/src/repositories/invoice.repository';
import { getSettingValue, setSettingValue } from '@/src/repositories/settings.repository';
import * as Notifications from 'expo-notifications';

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

const DAILY_SUMMARY_KEY = 'notif_daily_summary';
const STOCK_ALERT_KEY = 'notif_stock_alert';
const KIXIKILA_REMINDER_KEY = 'notif_kixikila_reminder';
const DEBT_REMINDER_KEY = 'notif_debt_reminder';

export type NotificationSettings = {
  dailySummary: boolean;
  stockAlert: boolean;
  kixikilaReminder: boolean;
  debtReminder: boolean;
};

export async function requestNotificationPermission(): Promise<boolean> {
  const { status } = await Notifications.requestPermissionsAsync();
  return status === 'granted';
}

export async function getNotificationSettings(): Promise<NotificationSettings> {
  const [daily, stock, kixikila, debt] = await Promise.all([
    getSettingValue(DAILY_SUMMARY_KEY),
    getSettingValue(STOCK_ALERT_KEY),
    getSettingValue(KIXIKILA_REMINDER_KEY),
    getSettingValue(DEBT_REMINDER_KEY),
  ]);

  return {
    dailySummary: daily === 'true',
    stockAlert: stock !== 'false',
    kixikilaReminder: kixikila !== 'false',
    debtReminder: debt === 'true',
  };
}

async function persistSetting(key: keyof NotificationSettings, value: boolean): Promise<void> {
  const keyMap: Record<keyof NotificationSettings, string> = {
    dailySummary: DAILY_SUMMARY_KEY,
    stockAlert: STOCK_ALERT_KEY,
    kixikilaReminder: KIXIKILA_REMINDER_KEY,
    debtReminder: DEBT_REMINDER_KEY,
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

// --- Lembrete de Caderneta ---

export async function scheduleDebtReminderCheck() {
  await Notifications.scheduleNotificationAsync({
    identifier: 'debt_check',
    content: { title: '__internal_debt_check__', body: '', data: { type: 'debt_check_trigger' } },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DAILY,
      hour: 19,
      minute: 0,
    },
  });
}

export async function checkAndNotifyStaleDebts() {
  const invoiceRepo = new InvoiceRepository(db);
  const staleDebts = await invoiceRepo.getStaleDebts(DEBT_THRESHOLD_DAYS);
  if (staleDebts.length === 0) return;

  const totalStale = staleDebts.reduce((sum, d) => sum + d.totalOwed, 0);
  const body = staleDebts.length === 1
    ? `${staleDebts[0].customerName} deve ${staleDebts[0].totalOwed.toLocaleString('pt-AO')} Kz há mais de ${DEBT_THRESHOLD_DAYS} dias.`
    : `${staleDebts.length} pessoas devem ${totalStale.toLocaleString('pt-AO')} Kz há mais de ${DEBT_THRESHOLD_DAYS} dias.`;

  await Notifications.scheduleNotificationAsync({
    identifier: `debt_reminder_${Date.now()}`, // único por disparo, para não sobrepor notificações reais anteriores
    content: { title: 'Dívidas antigas na Caderneta', body, data: { type: 'debt_reminder' } },
    trigger: null,
  });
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

  if (key === 'debtReminder') {
    if (value) await scheduleDebtReminderCheck();
    else await Notifications.cancelScheduledNotificationAsync('debt_check');
  }

  // stockAlert e kixikilaReminder não têm agendamento fixo próprio
  // (stockAlert é lido diretamente no dashboard; kixikilaReminder já é
  // agendado por ronda em kixikila.repository.ts, não precisa de toggle central aqui)

  await persistSetting(key, value);
  return true;
}