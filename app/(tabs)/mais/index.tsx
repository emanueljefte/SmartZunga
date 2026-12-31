import { AvatarInitials } from '@/src/components/AvatarInitials';
import { theme } from '@/src/constants/theme';
import { getProfilePhoto, getSettingValue } from '@/src/repositories/settings.repository';
import { AuthState, getAuthState, logoutAccount } from '@/src/services/auth.service';
import { router, useFocusEffect } from 'expo-router';
import {
  BarChart3,
  BookOpen,
  ChevronRight,
  Cloud,
  LogOut,
  PiggyBank,
  Settings,
  Users,
  UsersRound,
} from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Alert, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type Item = { icon: any; label: string; route: string; color: string; bg: string };

// Cada grupo com ícones coloridos, como nas Definições do WhatsApp.
const GROUPS: { title: string; items: Item[] }[] = [
  {
    title: 'NEGÓCIO',
    items: [
      { icon: Users, label: 'Clientes & Fornecedores', route: '/(tabs)/mais/clientes', color: '#1F5FA8', bg: '#E3EEFA' },
      { icon: BookOpen, label: 'Caderneta', route: '/(tabs)/mais/caderneta', color: '#C07A12', bg: '#FFF1D6' },
      { icon: BarChart3, label: 'Relatórios & Balanços', route: '/(tabs)/mais/relatorios', color: '#7A4FB5', bg: '#EEE6F8' },
    ],
  },
  {
    title: 'DINHEIRO',
    items: [
      { icon: PiggyBank, label: 'Poupança', route: '/(tabs)/mais/poupanca', color: '#1B6B4A', bg: '#DFF2E8' },
      { icon: UsersRound, label: 'Kixikila', route: '/(tabs)/mais/kixikila', color: '#0F7C86', bg: '#DDF1F3' },
    ],
  },
  {
    title: 'CONTA',
    items: [
      { icon: Settings, label: 'Definições', route: '/(tabs)/mais/definicoes', color: '#5F6B73', bg: '#ECEFF1' },
      { icon: Cloud, label: 'Conta na nuvem', route: '/(tabs)/mais/conta', color: '#1F5FA8', bg: '#E3EEFA' },
    ],
  },
];

export default function Mais() {
  const insets = useSafeAreaInsets();
  const [photo, setPhoto] = useState<string | null>(null);
  const [business, setBusiness] = useState('O meu negócio');
  const [owner, setOwner] = useState<string | null>(null);
  const [auth, setAuth] = useState<AuthState | null>(null);

  useFocusEffect(
    useCallback(() => {
      Promise.all([getProfilePhoto(), getSettingValue('business_name'), getSettingValue('owner_name'), getAuthState()])
        .then(([ph, biz, own, a]) => {
          setPhoto(ph);
          if (biz) setBusiness(biz);
          setOwner(own ?? null);
          setAuth(a);
        })
        .catch(() => {});
    }, []),
  );

  function handleLogout() {
    Alert.alert('Sair da Conta', 'Os teus dados continuam guardados neste telemóvel.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Sair',
        style: 'destructive',
        onPress: async () => {
          await logoutAccount();
          setAuth(await getAuthState());
        },
      },
    ]);
  }

  return (
    <View style={styles.container}>
      {/* Header com Safe Area Top */}
      <View style={[styles.header, { paddingTop: Math.max(insets.top, 16) + 8 }]}>
        <Text style={styles.title}>Mais Opções</Text>
      </View>

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, 16) + 20 }]}
        showsVerticalScrollIndicator={false}
      >
        {/* Topo tipo perfil: foto, nome do negócio e dono */}
        <Pressable
          style={({ pressed }) => [styles.profileCard, pressed && styles.btnPressed]}
          onPress={() => router.push('/(tabs)/mais/perfil')}
        >
          {photo ? (
            <Image source={{ uri: photo }} style={styles.profilePhoto} />
          ) : (
            <AvatarInitials name={business} size={64} />
          )}
          <View style={{ flex: 1 }}>
            <Text style={styles.profileName} numberOfLines={1}>{business}</Text>
            <Text style={styles.profileSub} numberOfLines={1}>{owner ? owner : 'Perfil do Negócio'}</Text>
            <Text style={styles.profileLink}>Ver perfil</Text>
          </View>
          <ChevronRight color={theme.colors.outline ?? 'rgba(0,0,0,0.3)'} size={18} />
        </Pressable>

        {GROUPS.map((group) => (
          <View key={group.title} style={{ gap: 8 }}>
            <Text style={styles.sectionLabel}>{group.title}</Text>
            <View style={styles.menuCard}>
              {group.items.map((item, index) => {
                const Icon = item.icon;
                const isLast = index === group.items.length - 1;
                return (
                  <Pressable
                    key={item.route}
                    style={({ pressed }) => [styles.menuRow, !isLast && styles.menuRowBorder, pressed && styles.btnPressed]}
                    onPress={() => router.push(item.route as any)}
                  >
                    <View style={[styles.iconContainer, { backgroundColor: item.bg }]}>
                      <Icon color={item.color} size={20} />
                    </View>
                    <Text style={styles.menuLabel}>{item.label}</Text>
                    <ChevronRight color={theme.colors.outline ?? 'rgba(0,0,0,0.3)'} size={18} />
                  </Pressable>
                );
              })}
            </View>
          </View>
        ))}

        {/* Terminar sessão: só aparece se tiveres conta na nuvem */}
        {auth?.hasAccount && (
          <Pressable style={({ pressed }) => [styles.logoutRow, pressed && styles.btnPressed]} onPress={handleLogout}>
            <LogOut size={20} color={theme.colors.error} />
            <Text style={styles.logoutText}>Sair da Conta</Text>
          </Pressable>
        )}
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
    paddingHorizontal: 20,
    paddingBottom: 16,
    backgroundColor: theme.colors.surfaceContainerLowest ?? '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.outlineVariant ?? 'rgba(0,0,0,0.06)',
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    color: theme.colors.onBackground,
    letterSpacing: -0.4,
  },
  content: {
    paddingHorizontal: 16,
    paddingTop: 20,
    gap: 18,
  },
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 16,
    borderRadius: 20,
    backgroundColor: theme.colors.surfaceContainerLowest ?? '#ffffff',
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant ?? 'rgba(0,0,0,0.06)',
  },
  profilePhoto: { width: 64, height: 64, borderRadius: 32 },
  profileName: { fontSize: 18, fontWeight: '800', color: theme.colors.onBackground },
  profileSub: { fontSize: 13, color: theme.colors.onSurfaceVariant, marginTop: 2 },
  profileLink: { fontSize: 12, fontWeight: '700', color: theme.colors.primary, marginTop: 4 },
  logoutRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingVertical: 14,
    borderRadius: 16,
    backgroundColor: theme.colors.surfaceContainerLowest ?? '#ffffff',
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant ?? 'rgba(0,0,0,0.06)',
  },
  logoutText: { fontSize: 15, fontWeight: '700', color: theme.colors.error },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: theme.colors.onSurfaceVariant,
    letterSpacing: 0.6,
    marginLeft: 4,
    marginBottom: 4,
  },
  menuCard: {
    backgroundColor: theme.colors.surfaceContainerLowest ?? '#ffffff',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant ?? 'rgba(0,0,0,0.06)',
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 16,
    gap: 14,
    backgroundColor: theme.colors.surfaceContainerLowest ?? '#ffffff',
  },
  menuRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.outlineVariant ?? 'rgba(0,0,0,0.05)',
  },
  iconContainer: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: theme.colors.surfaceContainerLow ?? '#f0f4f8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuLabel: {
    flex: 1,
    fontSize: 15,
    fontWeight: '600',
    color: theme.colors.onBackground,
  },
  btnPressed: {
    backgroundColor: theme.colors.surfaceContainerLow ?? '#f5f5f7',
    opacity: 0.9,
  },
});