import * as Notifications from 'expo-notifications';
import { getTodaySummary, getTotalReceivable } from './dashboard.repository';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true
  }),
});

export async function requestNotificationPermission(): Promise<boolean> {
  const { status } = await Notifications.requestPermissionsAsync();
  return status === 'granted';
}

// Agenda a notificação diária uma vez só — repete sozinha, não precisa
// reagendar todo dia (trigger tipo 'calendar' com hour/minute fixos).
export async function scheduleDailySummary() {
  await Notifications.cancelAllScheduledNotificationsAsync();

  await Notifications.scheduleNotificationAsync({
    content: {
      title: 'Resumo do dia',
      body: 'Toca para ver como foi hoje.',
      data: { type: 'daily_summary' },
    },
    trigger: { hour: 20, minute: 0, repeats: true },
  });
}

// Chamado pelo próprio handler da notificação (ou ao abrir o app perto das 20h)
// para montar o texto com dados reais, já que o conteúdo agendado é fixo.
export async function buildDailySummaryText(): Promise<string> {
  const [summary, receivable] = await Promise.all([getTodaySummary(), getTotalReceivable()]);

  if (summary.invoiceCount === 0) {
    return 'Ainda não registaste vendas hoje.';
  }

  let text = `Vendeste ${summary.totalSold.toLocaleString('pt-AO')} Kz em ${summary.invoiceCount} ${summary.invoiceCount === 1 ? 'venda' : 'vendas'}.`;
  if (receivable > 0) {
    text += ` Tens ${receivable.toLocaleString('pt-AO')} Kz para receber.`;
  }
  return text;
}