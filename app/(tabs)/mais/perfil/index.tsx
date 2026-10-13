import { ProfilePhotoPicker } from '@/src/components/ProfilePhotoPicker';
import { theme } from '@/src/constants/theme';
import { db } from '@/src/db/client';
import { CustomerRepository } from '@/src/repositories/customer.repository';
import { ProductRepository } from '@/src/repositories/product.repository';
import {
  getAccountCreatedAt,
  getProfilePhoto,
  getSettingValue,
  setProfilePhoto,
  setSettingValue,
} from '@/src/repositories/settings.repository';
import { getAuthState, logoutAccount, type AuthState } from '@/src/services/auth.service';
import { router, useFocusEffect } from 'expo-router';
import {
  ArrowLeft,
  Bell,
  ChevronRight,
  Cloud,
  Grid,
  LogOut,
  Package,
  Pencil,
  Users,
} from 'lucide-react-native';
import { useCallback, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const productRepo = new ProductRepository(db);
const customerRepo = new CustomerRepository(db);

export default function Perfil() {
  const insets = useSafeAreaInsets();

  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [businessName, setBusinessName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [createdAt, setCreatedAt] = useState<Date | null>(null);
  const [activeProducts, setActiveProducts] = useState(0);
  const [regularClients, setRegularClients] = useState(0);
  const [auth, setAuth] = useState<AuthState | null>(null);

  const [editing, setEditing] = useState(false);
  const [nameInput, setNameInput] = useState('');
  const [ownerNameInput, setOwnerNameInput] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  const nameRegex = /^[A-Za-zÀ-ÖØ-öø-ÿ']+(?:[ '][A-Za-zÀ-ÖØ-öø-ÿ']+)*$/;

  const handleNameChange = (text: string) => {
    setOwnerNameInput(text);

    const trimmed = text.trim();
    if (trimmed.length > 0 && trimmed.length < 2) {
      setErrorMessage('O nome deve ter pelo menos 2 caracteres.');
    } else if (trimmed.length > 0 && !nameRegex.test(trimmed)) {
      setErrorMessage('Insere apenas letras e espaços válidos.');
    } else {
      setErrorMessage('');
    }
  };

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
    setOwnerNameInput(owner ?? '');
  }

  async function handlePhotoChange(uri: string) {
    await setProfilePhoto(uri);
    setPhotoUri(uri);
  }

  async function handleSaveName() {
    const cleanBiz = nameInput.trim();
    const cleanOwner = ownerNameInput.trim().replace(/\s+/g, ' ');

    if (!cleanBiz) {
      setErrorMessage('O nome do negócio é obrigatório.');
      return;
    }

    if (cleanOwner && (!nameRegex.test(cleanOwner) || cleanOwner.length < 2)) {
      setErrorMessage('Por favor, insere um nome de proprietário válido.');
      return;
    }

    await setSettingValue('business_name', cleanBiz);
    await setSettingValue('owner_name', cleanOwner);

    setBusinessName(cleanBiz);
    setOwnerName(cleanOwner);
    setEditing(false);
    setErrorMessage('');
  }

  function handleCancelEdit() {
    setEditing(false);
    setNameInput(businessName);
    setOwnerNameInput(ownerName);
    setErrorMessage('');
  }

  function handleLogout() {
    Alert.alert('Sair da Conta', 'Os teus dados continuam guardados neste telemóvel.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Sair',
        style: 'destructive',
        onPress: async () => {
          await logoutAccount();
          load();
        },
      },
    ]);
  }

  // Formatação dinâmica do ano/período de adesão
  const currentYear = new Date().getFullYear();
  const createdYear = createdAt ? new Date(createdAt).getFullYear() : null;

  const memberSinceText = createdYear
    ? createdYear === currentYear
      ? 'Aderiu este ano'
      : `Membro desde ${createdYear}`
    : null;

  return (
    <View style={styles.container}>
      {/* Header com Safe Area Top */}
      <View style={[styles.header, { paddingTop: Math.max(insets.top, 16) + 4 }]}>
        <Pressable
          style={({ pressed }) => [styles.backBtn, pressed && styles.btnPressed]}
          onPress={() => router.back()}
          hitSlop={12}
        >
          <ArrowLeft size={20} color={theme.colors.onBackground} />
        </Pressable>
        <Text style={styles.headerTitle}>Perfil do Negócio</Text>
        <Pressable
          style={({ pressed }) => [styles.backBtn, pressed && styles.btnPressed]}
          onPress={() => router.push('/(tabs)/mais/definicoes/notificacoes')}
          hitSlop={12}
        >
          <Bell size={20} color={theme.colors.onBackground} />
        </Pressable>
      </View>

      <KeyboardAvoidingView
        style={styles.keyboardView}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[
            styles.content,
            { paddingBottom: Math.max(insets.bottom, 16) + 30 },
          ]}
          showsVerticalScrollIndicator={false}
        >
          {/* Card do Perfil */}
          <View style={styles.profileCard}>
            <ProfilePhotoPicker photoUri={photoUri} onChange={handlePhotoChange} size={88} />

            {!editing ? (
              <>
                <Text style={styles.name}>{businessName}</Text>
                <Text style={styles.subtitle}>
                  {ownerName ? `${ownerName}${memberSinceText ? ' · ' : ''}` : ''}
                  {memberSinceText ?? ''}
                </Text>
                <Pressable
                  style={({ pressed }) => [styles.editBtn, pressed && styles.btnPressed]}
                  onPress={() => setEditing(true)}
                >
                  <Pencil size={15} color={theme.colors.onSurface} />
                  <Text style={styles.editBtnText}>Editar Perfil</Text>
                </Pressable>
              </>
            ) : (
              <View style={styles.editForm}>
                {/* Nome do Negócio */}
                <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>NOME DO NEGÓCIO</Text>
                  <TextInput
                    style={styles.editInput}
                    value={nameInput}
                    onChangeText={(text) => {
                      // Permite digitação livre mas previne espaços no início
                      setNameInput(text.trimStart());
                    }}
                    placeholder="Ex: Cantinho da Maria"
                    placeholderTextColor={theme.colors.outline}
                    maxLength={40}
                  />
                </View>

                {/* Nome do Proprietário (Apenas Letras e Espaços) */}
                <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>TEU NOME (PROPRIETÁRIO)</Text>
                  <TextInput
                    style={[styles.editInput, errorMessage ? styles.inputError : null]}
                    value={ownerNameInput}
                    onChangeText={(text) => {
                      // Sanitiza em tempo real: bloqueia números e caracteres especiais
                      const cleanLettersOnly = text.replace(/[^A-Za-zÀ-ÖØ-öø-ÿ'\s]/g, '');
                      handleNameChange(cleanLettersOnly);
                    }}
                    placeholder="Ex: Maria Silva"
                    placeholderTextColor={theme.colors.outline}
                    maxLength={50}
                  />
                  {errorMessage ? <Text style={styles.errorText}>{errorMessage}</Text> : null}
                </View>

                {/* Ações de Guardar / Cancelar */}
                <View style={styles.editActions}>
                  <Pressable
                    style={({ pressed }) => [styles.editCancelBtn, pressed && styles.btnPressed]}
                    onPress={handleCancelEdit}
                  >
                    <Text style={styles.editCancelText}>Cancelar</Text>
                  </Pressable>
                  <Pressable
                    style={({ pressed }) => [styles.editSaveBtn, pressed && styles.btnPressed]}
                    onPress={handleSaveName}
                  >
                    <Text style={styles.editSaveText}>Guardar</Text>
                  </Pressable>
                </View>
              </View>
            )}
          </View>

          {/* Estatísticas Rápidas */}
          <Text style={styles.sectionTitle}>ESTATÍSTICAS RÁPIDAS</Text>
          <View style={styles.statsCard}>
            <View style={styles.statRow}>
              <View style={styles.statLeft}>
                <View style={styles.statIcon}>
                  <Package size={18} color={theme.colors.primary} />
                </View>
                <Text style={styles.statLabel}>Produtos Ativos</Text>
              </View>
              <Text style={styles.statValue}>{activeProducts}</Text>
            </View>

            <View style={styles.divider} />

            <View style={styles.statRow}>
              <View style={styles.statLeft}>
                <View style={styles.statIcon}>
                  <Users size={18} color={theme.colors.primary} />
                </View>
                <Text style={styles.statLabel}>Clientes Regulares</Text>
              </View>
              <Text style={styles.statValue}>{regularClients}</Text>
            </View>
          </View>

          {/* Opções e Configurações */}
          <Text style={styles.sectionTitle}>DEFINIÇÕES</Text>
          <View style={styles.linksCard}>
            <Pressable
              style={({ pressed }) => [styles.linkRow, styles.linkRowBorder, pressed && styles.btnPressed]}
              onPress={() => router.push('/(tabs)/mais/definicoes')}
            >
              <View style={styles.rowLeft}>
                <View style={styles.statIcon}>
                  <Grid size={18} color={theme.colors.primary} />
                </View>
                <Text style={styles.rowTitle}>Configurações da Conta</Text>
              </View>
              <ChevronRight size={18} color={theme.colors.outline ?? '#8e8e93'} />
            </Pressable>

            <Pressable
              style={({ pressed }) => [styles.linkRow, pressed && styles.btnPressed]}
              onPress={() => router.push('/(tabs)/mais/conta')}
            >
              <View style={styles.rowLeft}>
                <View style={styles.statIcon}>
                  <Cloud size={18} color={theme.colors.primary} />
                </View>
                <Text style={styles.rowTitle}>
                  {auth?.hasAccount ? 'Conta Cloud Ativa' : 'Criar Conta Cloud'}
                </Text>
              </View>
              <ChevronRight size={18} color={theme.colors.outline ?? '#8e8e93'} />
            </Pressable>
          </View>

          {/* Botão de Terminar Sessão */}
          {auth?.hasAccount && (
            <Pressable
              style={({ pressed }) => [styles.logoutBtn, pressed && styles.btnPressed]}
              onPress={handleLogout}
            >
              <LogOut size={18} color={theme.colors.error ?? '#d32f2f'} />
              <Text style={styles.logoutText}>Sair da Conta</Text>
            </Pressable>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  keyboardView: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.outlineVariant ?? 'rgba(0,0,0,0.06)',
    backgroundColor: theme.colors.surfaceContainerLowest ?? '#ffffff',
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: theme.colors.surfaceContainerLow ?? '#f2f2f7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: theme.colors.onBackground,
    letterSpacing: -0.3,
  },
  content: {
    paddingHorizontal: 16,
    paddingTop: 16,
    gap: 16,
  },
  profileCard: {
    backgroundColor: theme.colors.surfaceContainerLowest ?? '#ffffff',
    borderRadius: 20,
    padding: 20,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant ?? 'rgba(0,0,0,0.06)',
  },
  name: {
    color: theme.colors.onSurface,
    fontSize: 20,
    fontWeight: '800',
    marginTop: 12,
    textAlign: 'center',
  },
  subtitle: {
    color: theme.colors.onSurfaceVariant,
    fontSize: 13,
    marginTop: 4,
    textAlign: 'center',
    fontWeight: '500',
  },
  editBtn: {
    flexDirection: 'row',
    gap: 6,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant ?? '#e5e5ea',
    borderRadius: 20,
    paddingVertical: 8,
    paddingHorizontal: 16,
    marginTop: 14,
    backgroundColor: theme.colors.surfaceContainerLow ?? '#f8f9fa',
  },
  editBtnText: {
    color: theme.colors.onSurface,
    fontSize: 13,
    fontWeight: '600',
  },
  editForm: {
    width: '100%',
    marginTop: 16,
    gap: 12,
  },
  inputGroup: {
    gap: 4,
  },
  inputLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: theme.colors.onSurfaceVariant,
    letterSpacing: 0.5,
  },
  editInput: {
    backgroundColor: theme.colors.surfaceContainerLow ?? '#f8f9fa',
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 48,
    fontSize: 14,
    fontWeight: '600',
    color: theme.colors.onSurface,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant ?? '#e5e5ea',
  },
  inputError: {
    borderColor: theme.colors.error ?? '#d32f2f',
  },
  errorText: {
    color: theme.colors.error ?? '#d32f2f',
    fontSize: 12,
    marginTop: 4,
    fontWeight: '500',
  },
  editActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 8,
  },
  editCancelBtn: {
    flex: 1,
    backgroundColor: theme.colors.surfaceContainerLow ?? '#f2f2f7',
    borderRadius: 12,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  editCancelText: {
    color: theme.colors.onSurfaceVariant,
    fontSize: 13,
    fontWeight: '700',
  },
  editSaveBtn: {
    flex: 1,
    backgroundColor: theme.colors.primary,
    borderRadius: 12,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  editSaveText: {
    color: theme.colors.onPrimary,
    fontSize: 13,
    fontWeight: '700',
  },
  sectionTitle: {
    fontSize: 11,
    fontWeight: '700',
    color: theme.colors.onSurfaceVariant,
    letterSpacing: 0.6,
    marginLeft: 4,
    marginTop: 4,
  },
  statsCard: {
    backgroundColor: theme.colors.surfaceContainerLowest ?? '#ffffff',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant ?? 'rgba(0,0,0,0.06)',
    overflow: 'hidden',
  },
  statRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 14,
  },
  statLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  statIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: theme.colors.surfaceContainerLow ?? '#f0f4f8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  statLabel: {
    color: theme.colors.onSurface,
    fontSize: 14,
    fontWeight: '600',
  },
  statValue: {
    color: theme.colors.onSurface,
    fontSize: 16,
    fontWeight: '800',
  },
  divider: {
    height: 1,
    backgroundColor: theme.colors.outlineVariant ?? 'rgba(0,0,0,0.05)',
  },
  linksCard: {
    backgroundColor: theme.colors.surfaceContainerLowest ?? '#ffffff',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant ?? 'rgba(0,0,0,0.06)',
    overflow: 'hidden',
  },
  linkRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 14,
  },
  linkRowBorder: {
  borderBottomWidth: 1,
  borderBottomColor: theme.colors.outlineVariant ?? 'rgba(0,0,0,0.05)',
},
  rowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  rowTitle: {
    color: theme.colors.onSurface,
    fontSize: 14,
    fontWeight: '600',
  },
  logoutBtn: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    justifyContent: 'center',
    height: 48,
    borderRadius: 14,
    backgroundColor: theme.colors.surfaceContainerLowest ?? '#ffffff',
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant ?? 'rgba(0,0,0,0.06)',
    marginTop: 8,
  },
  logoutText: {
    color: theme.colors.error ?? '#d32f2f',
    fontSize: 14,
    fontWeight: '700',
  },
  btnPressed: {
    opacity: 0.85,
    transform: [{ scale: 0.98 }],
  },
});