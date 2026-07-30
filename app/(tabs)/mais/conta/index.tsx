import { ScreenHeader } from '@/src/components/ScreenHeader';
import { COLORS } from '@/src/constants/colors';
import { getAuthState, logoutAccount, type AuthState } from '@/src/repositories/auth.repository';
import { router, useFocusEffect } from 'expo-router';
import { Cloud, CloudOff, LogOut, RefreshCw } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

export default function Conta() {
  const [auth, setAuth] = useState<AuthState>({ hasAccount: false, email: null });
  const [syncing, setSyncing] = useState(false);

  useFocusEffect(
    useCallback(() => {
      getAuthState().then(setAuth);
    }, [])
  );

  async function handleSync() {
    setSyncing(true);
    // TODO: chamar o sync engine real quando existir
    await new Promise((r) => setTimeout(r, 800));
    setSyncing(false);
    Alert.alert('Sincronização', 'Ainda não está disponível — chega em breve.');
  }

  function handleLogout() {
    Alert.alert('Sair', 'Os teus dados continuam guardados neste telemóvel.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Sair',
        style: 'destructive',
        onPress: async () => {
          await logoutAccount();
          setAuth({ hasAccount: false, email: null });
        },
      },
    ]);
  }

  if (!auth.hasAccount) {
    return (
      <View style={styles.container}>
        <ScreenHeader title='Conta cloud' />
        <View style={styles.emptyState}>
          <CloudOff color="#8A8A8A" size={48} />
          <Text style={styles.emptyTitle}>Sem conta cloud</Text>
          <Text style={styles.emptyText}>
            Cria uma conta para guardar uma cópia dos teus dados online e nunca os perderes se
            trocares de telemóvel.
          </Text>
        </View>

        <Pressable style={styles.primaryBtn} onPress={() => router.push('/(tabs)/mais/conta/register')}>
          <Text style={styles.primaryBtnText}>Criar conta</Text>
        </Pressable>
        <Pressable style={styles.secondaryBtn} onPress={() => router.push('/(tabs)/mais/conta/login')}>
          <Text style={styles.secondaryBtnText}>Já tenho conta</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.connectedState}>
        <Cloud color={COLORS.primary} size={48} />
        <Text style={styles.emptyTitle}>Conta conectada</Text>
        <Text style={styles.emailText}>{auth.email}</Text>
      </View>

      <Pressable style={styles.primaryBtn} onPress={handleSync} disabled={syncing}>
        <RefreshCw color="#FFFFFF" size={18} />
        <Text style={styles.primaryBtnText}>{syncing ? 'A sincronizar...' : 'Sincronizar agora'}</Text>
      </Pressable>

      <Pressable style={styles.dangerBtn} onPress={handleLogout}>
        <LogOut color={COLORS.danger} size={18} />
        <Text style={styles.dangerBtnText}>Sair</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background, padding: 20, justifyContent: 'space-between' },
  emptyState: { alignItems: 'center', gap: 10,},
  connectedState: { alignItems: 'center', gap: 6, marginTop: 60 },
  emptyTitle: { color: '#FFFFFF', fontSize: 18, fontWeight: '600', marginTop: 8 },
  emptyText: { color: '#8A8A8A', fontSize: 14, textAlign: 'center', paddingHorizontal: 20, marginTop: 4 },
  emailText: { color: '#8A8A8A', fontSize: 14 },
  primaryBtn: {
    flexDirection: 'row',
    gap: 8,
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: { color: '#FFFFFF', fontSize: 16, fontWeight: '600' },
  secondaryBtn: { paddingVertical: 14, alignItems: 'center', marginTop: 8 },
  secondaryBtnText: { color: '#8A8A8A', fontSize: 14, fontWeight: '600' },
  dangerBtn: { flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', paddingVertical: 14 },
  dangerBtnText: { color: COLORS.danger, fontSize: 14, fontWeight: '600' },
});