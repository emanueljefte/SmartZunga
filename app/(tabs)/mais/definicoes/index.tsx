import { AlertConfig, AppAlertModal } from '@/src/components/AppAlertModal';
import { AvatarInitials } from '@/src/components/AvatarInitials';
import { SkeletonList } from '@/src/components/SkeletonList';
import { theme } from '@/src/constants/theme';
import { db } from '@/src/db/client';
import { SavingsRepository } from '@/src/repositories/savings.repository';
import { getLowStockThreshold, setLowStockThreshold } from '@/src/repositories/settings.repository';
import { AuthState, getAuthState, logoutAccount } from '@/src/services/auth.service';
import { hasPin, isBiometricAvailable, isLockEnabled, setLockEnabled } from '@/src/services/security.service';
import NetInfo from '@react-native-community/netinfo';
import { router, useFocusEffect } from 'expo-router';
import {
  ArrowLeft,
  Bell,
  ChevronRight,
  Fingerprint,
  Globe,
  Grid,
  LogOut,
  Package,
  PiggyBank,
  RefreshCw,
  ShieldOff,
} from 'lucide-react-native';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const savingsRepo = new SavingsRepository(db);

export default function Definicoes() {
  const insets = useSafeAreaInsets();

  const [auth, setAuth] = useState<AuthState | null>(null);
  const [biometricsEnabled, setBiometricsEnabled] = useState(false);
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [stockAlertEnabled, setStockAlertEnabled] = useState(true);
  const [savingsEnabled, setSavingsEnabled] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [hasPinExists, setHasPinExists] = useState(false);

  // Estado para controlo das modais com AppAlertModal
  const [alertConfig, setAlertConfig] = useState<AlertConfig>({
  visible: false,
  title: '',
  message: '',
});

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [])
  );

  async function loadData() {
    setLoading(true);
    try {
      const [authState, locked, biometricOk, threshold, savingsSettings, pinExists] =
        await Promise.all([
          getAuthState(),
          isLockEnabled(),
          isBiometricAvailable(),
          getLowStockThreshold(),
          savingsRepo.getSettings(),
          hasPin(),
        ]);

      setAuth(authState);
      setLastSyncedAt(authState?.lastSyncedAt ?? null);
      setBiometricsEnabled(locked);
      setBiometricAvailable(biometricOk);
      setStockAlertEnabled(threshold > 0);
      setSavingsEnabled(savingsSettings.enabled);
      setHasPinExists(pinExists);
    } catch (e) {
      // Tratamento gracioso de erro
    } finally {
      setLoading(false);
    }
  }

  const closeAlert = () => {
    setAlertConfig((prev) => ({ ...prev, visible: false }));
  };

  async function handleSync() {
    setSyncing(true);
    const net = await NetInfo.fetch();
    if (!net.isConnected) {
      setAlertConfig({
        visible: true,
        title: 'Sem ligação',
        message: 'Precisas de internet para sincronizar.',
        type: 'warning',
      });
      setSyncing(false);
      return;
    }
    setAlertConfig({
      visible: true,
      title: 'Em breve',
      message: 'A sincronização com a nuvem ainda não está disponível nesta versão.',
      type: 'info',
    });
    setSyncing(false);
  }

  async function handleToggleBiometrics(value: boolean) {
    const pinExists = await hasPin();
    if (value && !pinExists) {
      router.push('/(tabs)/mais/definicoes/criar-pin');
      return;
    }
    await setLockEnabled(value);
    setBiometricsEnabled(value);
  }

  async function handleToggleStockAlert(value: boolean) {
    await setLowStockThreshold(value ? 5 : 0);
    setStockAlertEnabled(value);
  }

  function handleLogout() {
    setAlertConfig({
      visible: true,
      title: 'Terminar Sessão',
      message: 'Tens a certeza que desejas sair da tua conta?',
      type: 'warning',
      confirmText: 'Sair',
      cancelText: 'Cancelar',
      onConfirm: async () => {
        closeAlert();
        await logoutAccount();
        router.replace('/(tabs)/mais/conta/login');
      },
    });
  }

  function handleRemovePin() {
  setAlertConfig({
    visible: true,
    title: 'Remover PIN',
    message: 'Para remover a proteção, terás de confirmar o teu PIN atual no ecrã seguinte.',
    type: 'warning',
    confirmText: 'Continuar',
    cancelText: 'Cancelar',
    showCancel: true,
    onCancel: closeAlert,
    onConfirm: () => {
      closeAlert();
      // Navega para o ecrã de PIN passando o modo de remoção
      router.push('/(tabs)/mais/definicoes/criar-pin?mode=remover');
    },
  });
}

  if (loading) {
    return (
      <View style={[styles.centered, { paddingTop: insets.top }]}>
        <SkeletonList count={3} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Header com padding seguro do Notch */}
      <View style={[styles.header, { paddingTop: Math.max(insets.top, 16) + 4 }]}>
        <Pressable
          style={({ pressed }) => [styles.backBtn, pressed && styles.btnPressed]}
          onPress={() => router.back()}
          hitSlop={12}
        >
          <ArrowLeft size={22} color={theme.colors.onBackground} />
        </Pressable>
        <Text style={styles.headerTitle}>Definições</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom, 16) + 40 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <Pressable
          style={({ pressed }) => [styles.profileCard, pressed && styles.btnPressed]}
          onPress={() => router.push('/(tabs)/mais/conta')}
        >
          <AvatarInitials name={auth?.name ?? 'U'} size={48} />
          <View style={styles.profileInfo}>
            <Text style={styles.profileName} numberOfLines={1}>
              {auth?.name || 'Sem conta'}
            </Text>
            <Text style={styles.profilePhone}>{auth?.phone ?? 'Toca para criar conta'}</Text>
          </View>
          <ChevronRight size={18} color={theme.colors.outline} />
        </Pressable>

        {auth?.hasAccount && (
          <>
            <Text style={styles.sectionHeaderTitle}>CONTA & SINCRONIZAÇÃO</Text>
            <View style={styles.sectionCard}>
              <View style={styles.syncRow}>
                <View style={styles.syncLeft}>
                  <RefreshCw size={20} color={theme.colors.primary} />
                  <View style={styles.textContainer}>
                    <Text style={styles.rowTitle}>Sincronização de Conta</Text>
                    <Text style={styles.rowSubtitle}>
                      {lastSyncedAt
                        ? `Última: ${new Date(lastSyncedAt).toLocaleString('pt-AO')}`
                        : 'Ainda não sincronizado'}
                    </Text>
                  </View>
                </View>
                <Pressable
                  style={({ pressed }) => [
                    styles.syncChipBtn,
                    pressed && styles.btnPressed,
                  ]}
                  onPress={handleSync}
                  disabled={syncing}
                >
                  {syncing ? (
                    <ActivityIndicator size="small" color={theme.colors.onPrimary} />
                  ) : (
                    <Text style={styles.syncChipBtnText}>Sincronizar</Text>
                  )}
                </Pressable>
              </View>
            </View>
          </>
        )}

        <Text style={styles.sectionHeaderTitle}>SEGURANÇA</Text>
        <View style={styles.sectionCard}>
          <Pressable
            style={({ pressed }) => [styles.optionRow, pressed && styles.btnPressed]}
            onPress={() =>
              router.push(
                hasPinExists
                  ? '/(tabs)/mais/definicoes/criar-pin?mode=trocar'
                  : '/(tabs)/mais/definicoes/criar-pin'
              )
            }
          >
            <View style={styles.rowLeft}>
              <Grid size={20} color={theme.colors.onSurfaceVariant} />
              <Text style={styles.rowTitle}>
                {hasPinExists ? 'Alterar PIN' : 'Criar PIN'}
              </Text>
            </View>
            <ChevronRight size={18} color={theme.colors.outline} />
          </Pressable>

          {hasPinExists && (
            <>
              <View style={styles.divider} />
              <Pressable
                style={({ pressed }) => [styles.optionRow, pressed && styles.btnPressed]}
                onPress={handleRemovePin}
              >
                <View style={styles.rowLeft}>
                  <ShieldOff size={20} color={theme.colors.error} />
                  <Text style={[styles.rowTitle, { color: theme.colors.error }]}>
                    Remover PIN
                  </Text>
                </View>
              </Pressable>
            </>
          )}

          {biometricAvailable && (
            <>
              <View style={styles.divider} />
              <View style={styles.optionRow}>
                <View style={styles.rowLeft}>
                  <Fingerprint size={20} color={theme.colors.onSurfaceVariant} />
                  <View style={styles.textContainer}>
                    <Text style={styles.rowTitle}>Pedir PIN ao Abrir</Text>
                    <Text style={styles.rowSubtitle}>Inclui impressão digital, se disponível</Text>
                  </View>
                </View>
                <Switch
                  value={biometricsEnabled}
                  onValueChange={handleToggleBiometrics}
                  trackColor={{
                    false: theme.colors.surfaceContainerHigh,
                    true: theme.colors.primary,
                  }}
                  thumbColor={theme.colors.onPrimary}
                />
              </View>
            </>
          )}
        </View>

        <Text style={styles.sectionHeaderTitle}>PREFERÊNCIAS</Text>
        <View style={styles.sectionCard}>
          <View style={styles.optionRow}>
            <View style={styles.rowLeft}>
              <Globe size={20} color={theme.colors.onSurfaceVariant} />
              <Text style={styles.rowTitle}>Idioma</Text>
            </View>
            <View style={styles.rowRight}>
              <Text style={styles.valueText}>Português</Text>
            </View>
          </View>

          <View style={styles.divider} />

          <View style={styles.optionRow}>
            <View style={styles.rowLeft}>
              <Package size={20} color={theme.colors.primary} />
              <View style={styles.textContainer}>
                <Text style={styles.rowTitle}>Alertas de Stock Baixo</Text>
                <Text style={styles.rowSubtitle}>Avisar no Início quando produto estiver a acabar</Text>
              </View>
            </View>
            <Switch
              value={stockAlertEnabled}
              onValueChange={handleToggleStockAlert}
              trackColor={{
                false: theme.colors.surfaceContainerHigh,
                true: theme.colors.primary,
              }}
              thumbColor={theme.colors.onPrimary}
            />
          </View>

          <View style={styles.divider} />

          <Pressable
            style={({ pressed }) => [styles.optionRow, pressed && styles.btnPressed]}
            onPress={() => router.push('/(tabs)/mais/poupanca')}
          >
            <View style={styles.rowLeft}>
              <PiggyBank size={20} color={theme.colors.tertiary} />
              <View style={styles.textContainer}>
                <Text style={styles.rowTitle}>Poupança Automática</Text>
                <Text style={styles.rowSubtitle}>
                  {savingsEnabled ? 'Ativa' : 'Desativada'} — configurar
                </Text>
              </View>
            </View>
            <ChevronRight size={18} color={theme.colors.outline} />
          </Pressable>

          <View style={styles.divider} />

          <Pressable
            style={({ pressed }) => [styles.optionRow, pressed && styles.btnPressed]}
            onPress={() => router.push('/(tabs)/mais/definicoes/notificacoes')}
          >
            <View style={styles.rowLeft}>
              <Bell size={20} color={theme.colors.onSurfaceVariant} />
              <Text style={styles.rowTitle}>Notificações</Text>
            </View>
            <ChevronRight size={18} color={theme.colors.outline} />
          </Pressable>
        </View>

        {auth?.hasAccount && (
          <Pressable
            style={({ pressed }) => [styles.logoutBtn, pressed && styles.btnPressed]}
            onPress={handleLogout}
          >
            <LogOut size={18} color={theme.colors.error} />
            <Text style={styles.logoutBtnText}>TERMINAR SESSÃO</Text>
          </Pressable>
        )}
      </ScrollView>

      {/* Componente Modal personalizado para substituir o Alert nativo */}
      <AppAlertModal
  visible={alertConfig.visible}
  title={alertConfig.title}
  message={alertConfig.message}
  type={alertConfig.type}
  confirmText={alertConfig.confirmText}
  cancelText={alertConfig.cancelText}
  showCancel={alertConfig.showCancel}
  onConfirm={alertConfig.onConfirm}
  onCancel={alertConfig.onCancel ?? closeAlert}
/>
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
  headerTitle: {
    ...theme.typography.headlineLg,
    color: theme.colors.onBackground,
    fontSize: 20,
    fontWeight: '700',
  },
  content: {
    paddingHorizontal: theme.spacing.marginMobile,
    paddingTop: theme.spacing.stackLg,
  },
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.surfaceContainerLowest,
    borderRadius: theme.rounded.lg,
    padding: theme.spacing.stackLg,
    marginBottom: theme.spacing.stackLg,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
    gap: theme.spacing.stackMd,
  },
  profileInfo: {
    flex: 1,
  },
  profileName: {
    ...theme.typography.headlineMd,
    color: theme.colors.onBackground,
    fontSize: 18,
    fontWeight: '700',
  },
  profilePhone: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
    fontSize: 14,
    marginTop: 2,
  },
  sectionHeaderTitle: {
    ...theme.typography.labelBold,
    color: theme.colors.primaryFixedDim,
    fontSize: 12,
    letterSpacing: 0.8,
    marginBottom: theme.spacing.stackSm,
    marginTop: theme.spacing.stackMd,
  },
  sectionCard: {
    backgroundColor: theme.colors.surfaceContainerLowest,
    borderRadius: theme.rounded.lg,
    paddingHorizontal: theme.spacing.stackMd,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
    marginBottom: theme.spacing.stackMd,
  },
  syncRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: theme.spacing.stackLg,
    gap: 12,
  },
  syncLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.stackMd,
    flex: 1,
  },
  syncChipBtn: {
    backgroundColor: theme.colors.surfaceContainerHigh,
    paddingHorizontal: theme.spacing.stackLg,
    paddingVertical: 10,
    borderRadius: theme.rounded.full,
    justifyContent: 'center',
    alignItems: 'center',
  },
  syncChipBtnText: {
    ...theme.typography.labelBold,
    color: theme.colors.primaryFixedDim,
    fontSize: 13,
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
  rowRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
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
  valueText: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
    fontSize: 14,
  },
  divider: {
    height: 1,
    backgroundColor: theme.colors.surfaceContainer,
  },
  logoutBtn: {
    height: 56,
    borderRadius: theme.rounded.md,
    borderWidth: 1,
    borderColor: theme.colors.errorContainer,
    backgroundColor: theme.colors.surfaceContainerLow,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    marginTop: theme.spacing.stackLg,
  },
  logoutBtnText: {
    ...theme.typography.labelBold,
    color: theme.colors.error,
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  btnPressed: {
    opacity: 0.8,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
});