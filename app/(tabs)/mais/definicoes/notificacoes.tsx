import { theme } from '@/src/constants/theme';
import {
  getNotificationSettings,
  toggleNotificationSetting,
  type NotificationSettings
} from '@/src/repositories/notifications.repository';
import { router, useFocusEffect } from 'expo-router';
import { ArrowLeft, BookOpen, Clock, Package, PiggyBank } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Alert, Linking, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

const DEFAULT_SETTINGS: NotificationSettings = {
  dailySummary: false, stockAlert: true, kixikilaReminder: true, debtReminder: false,
};

export default function Notificacoes() {
  const [settings, setSettings] = useState<NotificationSettings>(DEFAULT_SETTINGS);

  useFocusEffect(
    useCallback(() => {
      getNotificationSettings().then(setSettings);
    }, [])
  );

  async function handleToggle(key: keyof NotificationSettings, value: boolean) {
  const applied = await toggleNotificationSetting(key, value);

  if (!applied) {
    Alert.alert(
      'Permissão necessária',
      'Precisas de ativar as notificações para o SmartZunga nas definições do telemóvel.',
      [
        { text: 'Agora não', style: 'cancel' },
        { text: 'Abrir Definições', onPress: () => Linking.openSettings() },
      ]
    );
    return;
  }

  setSettings((prev) => ({ ...prev, [key]: value }));
}

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Pressable style={styles.backBtn} onPress={() => router.back()} hitSlop={12}>
          <ArrowLeft size={22} color={theme.colors.onBackground} />
        </Pressable>
        <Text style={styles.headerTitle}>Notificações</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.sectionCard}>
          <View style={styles.optionRow}>
            <View style={styles.rowLeft}>
              <Clock size={20} color={theme.colors.primary} />
              <View>
                <Text style={styles.rowTitle}>Resumo do Dia</Text>
                <Text style={styles.rowSubtitle}>Todos os dias às 20h</Text>
              </View>
            </View>
            <Switch
              value={settings.dailySummary}
              onValueChange={(v) => handleToggle('dailySummary', v)}
              trackColor={{ false: theme.colors.surfaceContainerHigh, true: theme.colors.primary }}
              thumbColor={theme.colors.onPrimary}
            />
          </View>

          <View style={styles.divider} />

          <View style={styles.optionRow}>
            <View style={styles.rowLeft}>
              <Package size={20} color={theme.colors.primary} />
              <View>
                <Text style={styles.rowTitle}>Stock Baixo</Text>
                <Text style={styles.rowSubtitle}>Aviso no Início quando produto está a acabar</Text>
              </View>
            </View>
            <Switch
              value={settings.stockAlert}
              onValueChange={(v) => handleToggle('stockAlert', v)}
              trackColor={{ false: theme.colors.surfaceContainerHigh, true: theme.colors.primary }}
              thumbColor={theme.colors.onPrimary}
            />
          </View>

          <View style={styles.divider} />

          <View style={styles.optionRow}>
            <View style={styles.rowLeft}>
              <PiggyBank size={20} color={theme.colors.tertiary} />
              <View>
                <Text style={styles.rowTitle}>Kixikila</Text>
                <Text style={styles.rowSubtitle}>Lembrete 1 dia antes da ronda</Text>
              </View>
            </View>
            <Switch
              value={settings.kixikilaReminder}
              onValueChange={(v) => handleToggle('kixikilaReminder', v)}
              trackColor={{ false: theme.colors.surfaceContainerHigh, true: theme.colors.primary }}
              thumbColor={theme.colors.onPrimary}
            />
          </View>

          <View style={styles.divider} />

          <View style={styles.optionRow}>
            <View style={styles.rowLeft}>
              <BookOpen size={20} color={theme.colors.error} />
              <View>
                <Text style={styles.rowTitle}>Lembrete de Caderneta</Text>
                <Text style={styles.rowSubtitle}>Avisar sobre dívidas antigas por cobrar</Text>
              </View>
            </View>
            <Switch
              value={settings.debtReminder}
              onValueChange={(v) => handleToggle('debtReminder', v)}
              trackColor={{ false: theme.colors.surfaceContainerHigh, true: theme.colors.primary }}
              thumbColor={theme.colors.onPrimary}
            />
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.background },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, paddingTop: 56, paddingBottom: 12 },
  backBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { color: theme.colors.onBackground, fontSize: 16, fontWeight: '600' },
  content: { padding: 20 },
  sectionCard: { backgroundColor: theme.colors.surfaceContainerLow, borderRadius: 16, padding: 4 },
  optionRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 14 },
  rowLeft: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 },
  rowTitle: { color: theme.colors.onSurface, fontSize: 14, fontWeight: '600' },
  rowSubtitle: { color: theme.colors.onSurfaceVariant, fontSize: 12, marginTop: 2 },
  divider: { height: 1, backgroundColor: theme.colors.outlineVariant, marginHorizontal: 14 },
});