import { theme } from '@/src/constants/theme';
import { router } from 'expo-router';
import { BarChart3, BookOpen, ChevronRight, PiggyBank, UserCircle, Users } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

const MENU_ITEMS = [
  { icon: UserCircle, label: 'Perfil', route: '/(tabs)/mais/perfil' },
  { icon: Users, label: 'Clientes/Fornecedores', route: '/(tabs)/mais/clientes' },
  { icon: PiggyBank, label: 'Poupança', route: '/(tabs)/mais/poupanca' },
  { icon: Users, label: 'Kixikila', route: '/(tabs)/mais/kixikila' },
  { icon: BookOpen, label: 'Caderneta', route: '/(tabs)/mais/caderneta' },
  { icon: BarChart3, label: 'Relatórios', route: '/(tabs)/mais/relatorios' },
] as const;

export default function Mais() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>Mais</Text>

      <View style={styles.menu}>
        {MENU_ITEMS.map((item) => (
          <Pressable key={item.route} style={styles.menuRow} onPress={() => router.push(item.route)}>
            <item.icon color={theme.colors.onSurfaceVariant} size={20} />
            <Text style={styles.menuLabel}>{item.label}</Text>
            <ChevronRight color={theme.colors.onSurfaceVariant} size={18} />
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.background, padding: 20, paddingTop: 60 },
  title: { color: theme.colors.onBackground, fontSize: 22, fontWeight: '700', marginBottom: 20 },
  menu: { backgroundColor: theme.colors.surfaceContainerLow, borderRadius: 16, overflow: 'hidden' },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 16,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.background,
  },
  menuLabel: { flex: 1, color: theme.colors.onBackground, fontSize: 15 },
});