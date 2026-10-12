import { theme } from '@/src/constants/theme';
import { router } from 'expo-router';
import {
  BarChart3,
  BookOpen,
  ChevronRight,
  PiggyBank,
  UserCircle,
  Users,
} from 'lucide-react-native';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const MENU_ITEMS = [
  { icon: UserCircle, label: 'Perfil do Negócio', route: '/(tabs)/mais/perfil' },
  { icon: Users, label: 'Clientes & Fornecedores', route: '/(tabs)/mais/clientes' },
  { icon: PiggyBank, label: 'Poupança', route: '/(tabs)/mais/poupanca' },
  { icon: Users, label: 'Kixikila', route: '/(tabs)/mais/kixikila' },
  { icon: BookOpen, label: 'Caderneta', route: '/(tabs)/mais/caderneta' },
  { icon: BarChart3, label: 'Relatórios & Balanços', route: '/(tabs)/mais/relatorios' },
] as const;

export default function Mais() {
  const insets = useSafeAreaInsets();

  return (
    <View style={styles.container}>
      {/* Header com Safe Area Top */}
      <View style={[styles.header, { paddingTop: Math.max(insets.top, 16) + 8 }]}>
        <Text style={styles.title}>Mais Opções</Text>
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom, 16) + 20 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.sectionLabel}>GESTÃO E FERRAMENTAS</Text>

        {/* Card do Menu de Opções */}
        <View style={styles.menuCard}>
          {MENU_ITEMS.map((item, index) => {
            const Icon = item.icon;
            const isLast = index === MENU_ITEMS.length - 1;

            return (
              <Pressable
                key={item.route}
                style={({ pressed }) => [
                  styles.menuRow,
                  !isLast && styles.menuRowBorder,
                  pressed && styles.btnPressed,
                ]}
                onPress={() => router.push(item.route as any)}
              >
                <View style={styles.iconContainer}>
                  <Icon color={theme.colors.primary} size={20} />
                </View>

                <Text style={styles.menuLabel}>{item.label}</Text>

                <ChevronRight
                  color={theme.colors.outline ?? 'rgba(0,0,0,0.3)'}
                  size={18}
                />
              </Pressable>
            );
          })}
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
    gap: 8,
  },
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