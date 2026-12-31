import { SkeletonList } from '@/src/components/SkeletonList';
import { theme } from '@/src/constants/theme';
import {
  getNotificationSettings,
  toggleNotificationSetting,
  type NotificationSettings,
} from '@/src/repositories/notifications.repository';
import { router, useFocusEffect } from 'expo-router';
import { ArrowLeft, BookOpen, Clock, Package, PiggyBank } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import {
  Alert,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const DEFAULT_SETTINGS: NotificationSettings = {
  dailySummary: false,
  stockAlert: true,
  kixikilaReminder: true,
  debtReminder: false,
  batchReminder: true,
};

export default function Notificacoes() {
  const insets = useSafeAreaInsets();
  const [settings, setSettings] = useState<NotificationSettings>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);

  useFocusEffect(
    useCallback(() => {
      let isMounted = true;
      getNotificationSettings()
        .then((res) => {
          if (isMounted) setSettings(res);
        })
        .finally(() => {
          if (isMounted) setLoading(false);
        });

      return () => {
        isMounted = false;
      };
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

  if (loading) {
    return (
      <View style={[styles.container, styles.centered, { paddingTop: insets.top }]}>
        <SkeletonList count={2} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Header com Dynamic Safe Area Inset */}
      <View style={[styles.header, { paddingTop: Math.max(insets.top, 16) + 4 }]}>
        <Pressable
          style={({ pressed }) => [styles.backBtn, pressed && styles.btnPressed]}
          onPress={() => router.back()}
          hitSlop={12}
        >
          <ArrowLeft size={22} color={theme.colors.onBackground} />
        </Pressable>
        <Text style={styles.headerTitle}>Notificações</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom, 16) + 20 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.sectionCard}>
          <View style={styles.optionRow}>
            <View style={styles.rowLeft}>
              <Clock size={20} color={theme.colors.primary} />
              <View style={styles.textContainer}>
                <Text style={styles.rowTitle}>Resumo do Dia</Text>
                <Text style={styles.rowSubtitle}>Todos os dias às 20h</Text>
              </View>
            </View>
            <Switch
              value={settings.dailySummary}
              onValueChange={(v) => handleToggle('dailySummary', v)}
              trackColor={{
                false: theme.colors.surfaceContainerHigh,
                true: theme.colors.primary,
              }}
              thumbColor={theme.colors.onPrimary}
            />
          </View>

          <View style={styles.divider} />

          <View style={styles.optionRow}>
            <View style={styles.rowLeft}>
              <Package size={20} color={theme.colors.primary} />
              <View style={styles.textContainer}>
                <Text style={styles.rowTitle}>Stock Baixo</Text>
                <Text style={styles.rowSubtitle}>
                  Aviso às 8h quando um produto ou insumo está a acabar
                </Text>
              </View>
            </View>
            <Switch
              value={settings.stockAlert}
              onValueChange={(v) => handleToggle('stockAlert', v)}
              trackColor={{
                false: theme.colors.surfaceContainerHigh,
                true: theme.colors.primary,
              }}
              thumbColor={theme.colors.onPrimary}
            />
          </View>

          <View style={styles.divider} />

          <View style={styles.optionRow}>
            <View style={styles.rowLeft}>
              <Clock size={20} color={theme.colors.primary} />
              <View style={styles.textContainer}>
                <Text style={styles.rowTitle}>Levas abertas</Text>
                <Text style={styles.rowSubtitle}>De manhã, pergunta se a leva já acabou</Text>
              </View>
            </View>
            <Switch
              value={settings.batchReminder}
              onValueChange={(v) => handleToggle('batchReminder', v)}
              trackColor={{
                false: theme.colors.surfaceContainerHigh,
                true: theme.colors.primary,
              }}
              thumbColor={theme.colors.onPrimary}
            />
          </View>

          <View style={styles.divider} />

          <View style={styles.optionRow}>
            <View style={styles.rowLeft}>
              <PiggyBank size={20} color={theme.colors.tertiary} />
              <View style={styles.textContainer}>
                <Text style={styles.rowTitle}>Kixikila</Text>
                <Text style={styles.rowSubtitle}>Lembrete 1 dia antes da ronda</Text>
              </View>
            </View>
            <Switch
              value={settings.kixikilaReminder}
              onValueChange={(v) => handleToggle('kixikilaReminder', v)}
              trackColor={{
                false: theme.colors.surfaceContainerHigh,
                true: theme.colors.primary,
              }}
              thumbColor={theme.colors.onPrimary}
            />
          </View>

          <View style={styles.divider} />

          <View style={styles.optionRow}>
            <View style={styles.rowLeft}>
              <BookOpen size={20} color={theme.colors.error} />
              <View style={styles.textContainer}>
                <Text style={styles.rowTitle}>Lembrete de Caderneta</Text>
                <Text style={styles.rowSubtitle}>Avisar sobre dívidas antigas por cobrar</Text>
              </View>
            </View>
            <Switch
              value={settings.debtReminder}
              onValueChange={(v) => handleToggle('debtReminder', v)}
              trackColor={{
                false: theme.colors.surfaceContainerHigh,
                true: theme.colors.primary,
              }}
              thumbColor={theme.colors.onPrimary}
            />
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: theme.spacing.marginMobile,
    paddingBottom: theme.spacing.stackMd,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.surfaceContainer,
    backgroundColor: theme.colors.surfaceContainerLowest ?? '#ffffff',
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: theme.rounded.full,
    backgroundColor: theme.colors.surfaceContainerLow,
    justifyContent: 'center',
    alignItems: 'center',
  },
  btnPressed: {
    opacity: 0.8,
  },
  headerTitle: {
    ...theme.typography.headlineLg,
    color: theme.colors.onBackground,
    fontSize: 18,
    fontWeight: '700',
  },
  content: {
    paddingHorizontal: theme.spacing.marginMobile,
    paddingTop: theme.spacing.stackLg,
  },
  sectionCard: {
    backgroundColor: theme.colors.surfaceContainerLowest,
    borderRadius: theme.rounded.lg,
    paddingHorizontal: theme.spacing.stackMd,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: theme.spacing.stackMd,
    minHeight: 56,
    gap: 12,
  },
  rowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.stackMd,
    flex: 1,
  },
  textContainer: {
    flex: 1,
  },
  rowTitle: {
    ...theme.typography.headlineMd,
    color: theme.colors.onBackground,
    fontSize: 15,
    fontWeight: '600',
  },
  rowSubtitle: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
    fontSize: 12,
    marginTop: 2,
  },
  divider: {
    height: 1,
    backgroundColor: theme.colors.surfaceContainer,
  },
  centered: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
});