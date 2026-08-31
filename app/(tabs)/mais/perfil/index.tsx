import { ProfilePhotoPicker } from '@/src/components/ProfilePhotoPicker';
import { theme } from '@/src/constants/theme';
import { db } from '@/src/db/client';
import { CustomerRepository } from '@/src/repositories/customer.repository';
import { ProductRepository } from '@/src/repositories/product.repository';
import { getAccountCreatedAt, getProfilePhoto, getSettingValue, setProfilePhoto, setSettingValue } from '@/src/repositories/settings.repository';
import { getAuthState, logoutAccount, type AuthState } from '@/src/services/auth.service';
import { router, useFocusEffect } from 'expo-router';
import { ArrowLeft, Bell, ChevronRight, Cloud, Grid, LogOut, Package, Pencil, Users } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

const productRepo = new ProductRepository(db);
const customerRepo = new CustomerRepository(db);

export default function Perfil() {
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [businessName, setBusinessName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [createdAt, setCreatedAt] = useState<Date | null>(null);
  const [activeProducts, setActiveProducts] = useState(0);
  const [regularClients, setRegularClients] = useState(0);
  const [auth, setAuth] = useState<AuthState | null>(null);
  const [editing, setEditing] = useState(false);
  const [nameInput, setNameInput] = useState('');

  useFocusEffect(
    useCallback(() => {
      load();
    }, [])
  );

  async function load() {
    const [photo, biz, owner, created, products, clients, authState] = await Promise.all([
      getProfilePhoto(),
      getSettingValue('business_name'),
      getSettingValue('owner_name'),
      getAccountCreatedAt(),
      productRepo.countActive(),
      customerRepo.countRegularClients(),
      getAuthState(),
    ]);
    setPhotoUri(photo);
    setBusinessName(biz ?? 'O meu negócio');
    setOwnerName(owner ?? '');
    setCreatedAt(created);
    setActiveProducts(products);
    setRegularClients(clients);
    setAuth(authState);
    setNameInput(biz ?? '');
  }

  async function handlePhotoChange(uri: string) {
    await setProfilePhoto(uri);
    setPhotoUri(uri);
  }

  async function handleSaveName() {
    if (!nameInput.trim()) return;
    await setSettingValue('business_name', nameInput.trim());
    setBusinessName(nameInput.trim());
    setEditing(false);
  }

  function handleLogout() {
    Alert.alert('Sair da Conta', 'Os teus dados continuam guardados neste telemóvel.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Sair', style: 'destructive', onPress: async () => { await logoutAccount(); load(); } },
    ]);
  }

  const memberSinceYear = createdAt?.getFullYear();

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Pressable style={styles.backBtn} onPress={() => router.back()} hitSlop={12}>
          <ArrowLeft size={22} color={theme.colors.onBackground} />
        </Pressable>
        <Text style={styles.headerTitle}>Perfil</Text>
        <Pressable onPress={() => router.push('/(tabs)/mais/definicoes/notificacoes')} hitSlop={12}>
          <Bell size={20} color={theme.colors.onBackground} />
        </Pressable>
      </View>

      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.profileCard}>
          <ProfilePhotoPicker photoUri={photoUri} onChange={handlePhotoChange} size={88} />

          {!editing ? (
            <>
              <Text style={styles.name}>{businessName}</Text>
              <Text style={styles.subtitle}>
                {ownerName ? `${ownerName} · ` : ''}Membro desde {memberSinceYear ?? '—'}
              </Text>
              <Pressable style={styles.editBtn} onPress={() => setEditing(true)}>
                <Pencil size={16} color={theme.colors.onSurface} />
                <Text style={styles.editBtnText}>Editar Perfil</Text>
              </Pressable>
            </>
          ) : (
            <View style={styles.editForm}>
              <TextInput
                style={styles.editInput}
                value={nameInput}
                onChangeText={setNameInput}
                placeholder="Nome do negócio"
                placeholderTextColor={theme.colors.outline}
                autoFocus
              />
              <View style={styles.editActions}>
                <Pressable style={styles.editCancelBtn} onPress={() => { setEditing(false); setNameInput(businessName); }}>
                  <Text style={styles.editCancelText}>Cancelar</Text>
                </Pressable>
                <Pressable style={styles.editSaveBtn} onPress={handleSaveName}>
                  <Text style={styles.editSaveText}>Guardar</Text>
                </Pressable>
              </View>
            </View>
          )}
        </View>

        <Text style={styles.sectionTitle}>Estatísticas Rápidas</Text>
        <View style={styles.statsCard}>
          <View style={styles.statRow}>
            <View style={styles.statLeft}>
              <View style={styles.statIcon}><Package size={18} color={theme.colors.onSurfaceVariant} /></View>
              <Text style={styles.statLabel}>Produtos Ativos</Text>
            </View>
            <Text style={styles.statValue}>{activeProducts}</Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.statRow}>
            <View style={styles.statLeft}>
              <View style={styles.statIcon}><Users size={18} color={theme.colors.onSurfaceVariant} /></View>
              <Text style={styles.statLabel}>Clientes Regulares</Text>
            </View>
            <Text style={styles.statValue}>{regularClients}</Text>
          </View>
        </View>

        <Pressable style={styles.linkRow} onPress={() => router.push('/(tabs)/mais/definicoes')}>
          <View style={styles.rowLeft}>
            <Grid size={20} color={theme.colors.onSurfaceVariant} />
            <Text style={styles.rowTitle}>Configurações da Conta</Text>
          </View>
          <ChevronRight size={18} color={theme.colors.outline} />
        </Pressable>

        <Pressable style={styles.linkRow} onPress={() => router.push('/(tabs)/mais/conta')}>
          <View style={styles.rowLeft}>
            <Cloud size={20} color={theme.colors.onSurfaceVariant} />
            <Text style={styles.rowTitle}>{auth?.hasAccount ? 'Conta Cloud' : 'Criar Conta Cloud'}</Text>
          </View>
          <ChevronRight size={18} color={theme.colors.outline} />
        </Pressable>

        {auth?.hasAccount && (
          <Pressable style={styles.logoutBtn} onPress={handleLogout}>
            <LogOut size={18} color={theme.colors.error} />
            <Text style={styles.logoutText}>Sair da Conta</Text>
          </Pressable>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.background },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, paddingTop: 56, paddingBottom: 12 },
  backBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { color: theme.colors.onBackground, fontSize: 17, fontWeight: '700' },
  content: { padding: 20, gap: 16, paddingBottom: 40 },
  profileCard: { backgroundColor: theme.colors.surfaceContainerLow, borderRadius: 20, padding: 24, alignItems: 'center' },
  name: { color: theme.colors.onSurface, fontSize: 20, fontWeight: '700', marginTop: 12 },
  subtitle: { color: theme.colors.onSurfaceVariant, fontSize: 13, marginTop: 4, textAlign: 'center' },
  editBtn: { flexDirection: 'row', gap: 6, alignItems: 'center', borderWidth: 1, borderColor: theme.colors.outline, borderRadius: 20, paddingVertical: 8, paddingHorizontal: 16, marginTop: 14 },
  editBtnText: { color: theme.colors.onSurface, fontSize: 13, fontWeight: '600' },
  editForm: { width: '100%', marginTop: 12, gap: 8 },
  editInput: { backgroundColor: theme.colors.surfaceContainer, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15, color: theme.colors.onSurface, textAlign: 'center' },
  editActions: { flexDirection: 'row', gap: 8 },
  editCancelBtn: { flex: 1, backgroundColor: theme.colors.surfaceContainer, borderRadius: 10, paddingVertical: 10, alignItems: 'center' },
  editCancelText: { color: theme.colors.onSurfaceVariant, fontSize: 13, fontWeight: '600' },
  editSaveBtn: { flex: 1, backgroundColor: theme.colors.primary, borderRadius: 10, paddingVertical: 10, alignItems: 'center' },
  editSaveText: { color: theme.colors.onPrimary, fontSize: 13, fontWeight: '600' },
  sectionTitle: { color: theme.colors.onBackground, fontSize: 15, fontWeight: '700' },
  statsCard: { backgroundColor: theme.colors.surfaceContainerLow, borderRadius: 16 },
  statRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16 },
  statLeft: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  statIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: theme.colors.surfaceContainerHigh, alignItems: 'center', justifyContent: 'center' },
  statLabel: { color: theme.colors.onSurface, fontSize: 14 },
  statValue: { color: theme.colors.onSurface, fontSize: 18, fontWeight: '700' },
  divider: { height: 1, backgroundColor: theme.colors.outlineVariant, marginHorizontal: 16 },
  linkRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: theme.colors.surfaceContainerLow, borderRadius: 14, padding: 16 },
  rowLeft: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  rowTitle: { color: theme.colors.onSurface, fontSize: 14, fontWeight: '600' },
  logoutBtn: { flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', paddingVertical: 14, marginTop: 4 },
  logoutText: { color: theme.colors.error, fontSize: 14, fontWeight: '700' },
});