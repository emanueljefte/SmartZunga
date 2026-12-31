import { AvatarInitials } from '@/src/components/AvatarInitials';
import { theme } from '@/src/constants/theme';
import { AuthState, getAuthState, logoutAccount } from '@/src/services/auth.service';
import { pullAllData, runFullSync } from '@/src/sync/sync-engine';
import { router, useFocusEffect } from 'expo-router';
import {
  ArrowLeft,
  Cloud,
  CloudOff,
  LogOut,
  CloudDownload,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react-native';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const EMPTY_AUTH: AuthState = {
  hasAccount: false,
  name: null,
  phone: null,
  lastSyncedAt: null,
  pendingChanges: 0,
};

export default function Conta() {
  const insets = useSafeAreaInsets();
  const [auth, setAuth] = useState<AuthState>(EMPTY_AUTH);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [restoring, setRestoring] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let isMounted = true;
      getAuthState()
        .then((a) => {
          if (isMounted) setAuth(a);
        })
        .finally(() => {
          if (isMounted) setLoading(false);
        });

      return () => {
        isMounted = false;
      };
    }, [])
  );

  async function handleSync() {
    setSyncing(true);
    try {
      const result = await runFullSync();

      if (!result.success) {
        Alert.alert(
          'Sincronização',
          result.error ?? `${result.failed} alterações falharam ao sincronizar.`
        );
      } else {
        Alert.alert(
          'Sincronização',
          `${result.pushed} alterações enviadas com sucesso.`
        );
      }

      const updated = await getAuthState();
      setAuth(updated);
    } catch (err) {
      Alert.alert(
        'Erro de Ligação',
        'Não foi possível concluir a sincronização. Verifica a tua ligação à internet.'
      );
    } finally {
      setSyncing(false);
    }
  }

  function handleRestore() {
    Alert.alert(
      'Restaurar da nuvem',
      'Vai trazer para este telemóvel os dados guardados na nuvem que ainda não existem aqui. Não apaga nem altera o que já tens.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Restaurar',
          onPress: async () => {
            setRestoring(true);
            try {
              const r = await pullAllData();
              if (!r.success && r.error) {
                Alert.alert('Restaurar', r.error);
              } else if (r.restored === 0 && r.failed === 0) {
                Alert.alert('Restaurar', 'Já tens tudo neste telemóvel. Nada de novo na nuvem.');
              } else {
                Alert.alert(
                  'Restaurar',
                  `${r.restored} registos restaurados.` + (r.failed > 0 ? ` ${r.failed} não foi possível restaurar.` : '')
                );
              }
              setAuth(await getAuthState());
            } catch {
              Alert.alert('Erro de Ligação', 'Não foi possível restaurar. Verifica a tua ligação à internet.');
            } finally {
              setRestoring(false);
            }
          },
        },
      ]
    );
  }

  function handleLogout() {
    Alert.alert(
      'Sair da Conta',
      'Os teus dados continuam guardados neste telemóvel.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Sair',
          style: 'destructive',
          onPress: async () => {
            await logoutAccount();
            setAuth(EMPTY_AUTH);
          },
        },
      ]
    );
  }

  if (loading) {
    return (
      <View style={[styles.centered, { paddingTop: insets.top }]}>
        <ActivityIndicator size="large" color={theme.colors.primary} />
      </View>
    );
  }

  if (!auth.hasAccount) {
    return (
      <View style={styles.container}>
        {/* Header com Safe Area Inset superior */}
        <View style={[styles.header, { paddingTop: Math.max(insets.top, 16) + 4 }]}>
          <Pressable style={styles.backBtn} onPress={() => router.back()} hitSlop={12}>
            <ArrowLeft size={22} color={theme.colors.onBackground} />
          </Pressable>
          <View style={styles.headerTextContainer}>
            <Text style={styles.headerTitle} numberOfLines={1}>
              Conta Cloud
            </Text>
            <Text style={styles.headerSubtitle} numberOfLines={1}>
              Garante o backup automático dos teus dados.
            </Text>
          </View>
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
          <View style={styles.emptyCard}>
            <View style={styles.emptyIconCircle}>
              <CloudOff color={theme.colors.outline} size={40} />
            </View>
            <Text style={styles.emptyTitle}>Sem Conta Conectada</Text>
            <Text style={styles.emptyText}>
              Cria uma conta para guardar o teu nome e telefone neste telemóvel. A
              sincronização com a nuvem estará disponível numa próxima atualização.
            </Text>
          </View>

          <View style={styles.actionButtonsGap}>
            <Pressable
              style={styles.primaryBtn}
              onPress={() => router.push('/(tabs)/mais/conta/register')}
            >
              <Text style={styles.primaryBtnText}>Criar Nova Conta</Text>
            </Pressable>
            <Pressable
              style={styles.secondaryBtn}
              onPress={() => router.push('/(tabs)/mais/conta/login')}
            >
              <Text style={styles.secondaryBtnText}>Já Tenho Uma Conta</Text>
            </Pressable>
          </View>
        </ScrollView>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Header com Safe Area Inset superior */}
      <View style={[styles.header, { paddingTop: Math.max(insets.top, 16) + 4 }]}>
        <Pressable style={styles.backBtn} onPress={() => router.back()} hitSlop={12}>
          <ArrowLeft size={22} color={theme.colors.onBackground} />
        </Pressable>
        <View style={styles.headerTextContainer}>
          <Text style={styles.headerTitle} numberOfLines={1}>
            Conta
          </Text>
          <Text style={styles.headerSubtitle} numberOfLines={1}>
            Gere o teu perfil neste telemóvel.
          </Text>
        </View>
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
        <View style={styles.userCard}>
          <AvatarInitials name={auth.name ?? 'U'} size={56} />
          <View style={styles.userInfo}>
            <Text style={styles.userName} numberOfLines={1}>
              {auth.name || 'Utilizador'}
            </Text>
            <Text style={styles.userPhone} numberOfLines={1}>
              {auth.phone}
            </Text>
          </View>
        </View>

        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <View style={styles.cardHeaderTitleRow}>
              <RefreshCw size={18} color={theme.colors.primary} />
              <Text style={styles.cardTitle}>Sincronização</Text>
            </View>
            <Cloud size={20} color={theme.colors.primary} />
          </View>

          <View style={styles.syncStatusBody}>
            <Text style={styles.syncLabel}>Última sincronização:</Text>
            <Text style={styles.syncTimeText}>
              {auth.lastSyncedAt
                ? new Date(auth.lastSyncedAt).toLocaleString('pt-AO')
                : 'Nunca'}
            </Text>
          </View>

          {auth.pendingChanges > 0 && (
            <Text style={styles.pendingText}>
              {auth.pendingChanges}{' '}
              {auth.pendingChanges === 1 ? 'alteração' : 'alterações'} por enviar
            </Text>
          )}

          <Pressable
            style={[styles.syncBtn, syncing && styles.syncBtnDisabled]}
            onPress={handleSync}
            disabled={syncing}
          >
            {syncing ? (
              <ActivityIndicator color={theme.colors.onPrimary} size="small" />
            ) : (
              <>
                <RefreshCw size={18} color={theme.colors.onPrimary} />
                <Text style={styles.syncBtnText}>Sincronizar Agora</Text>
              </>
            )}
          </Pressable>
          <Pressable
            style={[styles.syncBtn, { marginTop: 10 }, restoring && styles.syncBtnDisabled]}
            onPress={handleRestore}
            disabled={restoring || syncing}
          >
            {restoring ? (
              <ActivityIndicator color={theme.colors.onPrimary} size="small" />
            ) : (
              <>
                <CloudDownload size={18} color={theme.colors.onPrimary} />
                <Text style={styles.syncBtnText}>Restaurar da nuvem</Text>
              </>
            )}
          </Pressable>
        </View>

        <View style={styles.card}>
          <View style={styles.cardHeaderTitleRow}>
            <ShieldCheck size={20} color={theme.colors.primary} />
            <Text style={styles.securityTitle}>Os teus dados</Text>
          </View>
          <Text style={styles.securityText}>
            Vendas, stock e caderneta ficam guardados neste telemóvel, protegidos
            pelo teu PIN de conta.
          </Text>
        </View>

        <Pressable style={styles.logoutBtn} onPress={handleLogout}>
          <LogOut size={18} color={theme.colors.onBackground} />
          <Text style={styles.logoutBtnText}>Sair da Conta</Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  centered: {
    flex: 1,
    backgroundColor: theme.colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pendingText: {
    color: theme.colors.tertiary,
    fontSize: 12,
    fontWeight: '600',
    marginTop: 6,
    textAlign: 'center',
  },
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  header: {
    paddingHorizontal: theme.spacing.marginMobile,
    paddingBottom: theme.spacing.stackMd,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.surfaceContainer,
  },
  headerTextContainer: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 8,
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
    fontWeight: '800',
  },
  headerSubtitle: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
    fontSize: 12,
    marginTop: 2,
  },
  content: {
    paddingHorizontal: theme.spacing.marginMobile,
    paddingTop: theme.spacing.stackLg,
    gap: theme.spacing.stackLg,
  },
  userCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.surfaceContainerLowest,
    borderRadius: theme.rounded.lg,
    padding: theme.spacing.stackLg,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
    gap: theme.spacing.stackMd,
  },
  userInfo: {
    flex: 1,
  },
  userName: {
    ...theme.typography.headlineMd,
    color: theme.colors.onBackground,
    fontSize: 18,
    fontWeight: '700',
  },
  userPhone: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
    fontSize: 14,
    marginTop: 2,
  },
  card: {
    backgroundColor: theme.colors.surfaceContainerLowest,
    borderRadius: theme.rounded.lg,
    padding: theme.spacing.stackLg,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: theme.spacing.stackMd,
  },
  cardHeaderTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.stackSm,
  },
  cardTitle: {
    ...theme.typography.headlineMd,
    color: theme.colors.onBackground,
    fontSize: 16,
    fontWeight: '700',
  },
  syncStatusBody: {
    alignItems: 'center',
    marginVertical: theme.spacing.stackMd,
  },
  syncLabel: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
    fontSize: 14,
  },
  syncTimeText: {
    ...theme.typography.headlineLg,
    color: theme.colors.primary,
    fontSize: 20,
    fontWeight: '800',
    marginTop: 4,
  },
  syncBtn: {
    height: 52,
    backgroundColor: theme.colors.primary,
    borderRadius: theme.rounded.default,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    marginTop: theme.spacing.stackSm,
  },
  syncBtnDisabled: {
    opacity: 0.6,
  },
  syncBtnText: {
    ...theme.typography.mobileAction,
    color: theme.colors.onPrimary,
    fontSize: 15,
  },
  securityTitle: {
    ...theme.typography.headlineMd,
    color: theme.colors.primary,
    fontSize: 16,
    fontWeight: '700',
  },
  securityText: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
    fontSize: 14,
    lineHeight: 20,
    marginTop: theme.spacing.stackSm,
  },
  logoutBtn: {
    height: 52,
    borderRadius: theme.rounded.default,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    backgroundColor: theme.colors.surfaceContainerLow,
    marginTop: theme.spacing.stackSm,
  },
  logoutBtnText: {
    ...theme.typography.labelBold,
    color: theme.colors.onBackground,
    fontSize: 15,
  },
  emptyCard: {
    backgroundColor: theme.colors.surfaceContainerLowest,
    borderRadius: theme.rounded.lg,
    padding: theme.spacing.stackLg,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
  },
  emptyIconCircle: {
    width: 64,
    height: 64,
    borderRadius: theme.rounded.full,
    backgroundColor: theme.colors.surfaceContainerLow,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: theme.spacing.stackMd,
  },
  emptyTitle: {
    ...theme.typography.headlineMd,
    color: theme.colors.onBackground,
    fontSize: 18,
    marginBottom: theme.spacing.stackSm,
  },
  emptyText: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
    textAlign: 'center',
    lineHeight: 20,
  },
  actionButtonsGap: {
    gap: theme.spacing.stackMd,
  },
  primaryBtn: {
    height: 56,
    backgroundColor: theme.colors.primary,
    borderRadius: theme.rounded.full,
    justifyContent: 'center',
    alignItems: 'center',
  },
  primaryBtnText: {
    ...theme.typography.mobileAction,
    color: theme.colors.onPrimary,
  },
  secondaryBtn: {
    height: 56,
    backgroundColor: theme.colors.surfaceContainerLow,
    borderRadius: theme.rounded.full,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
  },
  secondaryBtnText: {
    ...theme.typography.mobileAction,
    color: theme.colors.onBackground,
  },
});