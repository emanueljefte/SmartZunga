import { COLORS } from '@/src/constants/colors';
import { db } from '@/src/db/client';
import { InvoiceRepository } from '@/src/repositories/invoice.repository';
import { router, useFocusEffect } from 'expo-router';
import { BarChart3, BookOpen, ChevronRight, Cloud, PiggyBank, Settings, Users } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

const invoiceRepo = new InvoiceRepository(db);

const MENU_ITEMS = [
  { icon: Users, label: 'Clientes/Fornecedores', route: '/(tabs)/mais/clientes' },
  { icon: PiggyBank, label: 'Poupança', route: '/(tabs)/mais/poupanca' },
  { icon: Users, label: 'Kixikila', route: '/(tabs)/mais/kixikila' },
  { icon: BarChart3, label: 'Relatórios', route: '/(tabs)/mais/relatorios' },
  { icon: Cloud, label: 'Conta', route: '/(tabs)/mais/conta' },
  { icon: Settings, label: 'Definições', route: '/(tabs)/mais/definicoes' },
] as const;

export default function Mais() {
  const [totalOwed, setTotalOwed] = useState(0);

  useFocusEffect(
  useCallback(() => {
    invoiceRepo.getDebtsByCustomer().then((debts) => {
      setTotalOwed(debts.reduce((sum, d) => sum + d.totalOwed, 0));
    });
  }, [])
);

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Mais</Text>

      <View style={styles.menu}>
        {MENU_ITEMS.map((item) => (
          <Pressable key={item.route} style={styles.menuRow} onPress={() => router.push(item.route)}>
            <item.icon color="#8A8A8A" size={20} />
            <Text style={styles.menuLabel}>{item.label}</Text>
            <ChevronRight color="#8A8A8A" size={18} />
          </Pressable>
        ))}
        <Pressable style={styles.menuRow} onPress={() => router.push('/(tabs)/mais/caderneta')}>
  <BookOpen color={COLORS.textMuted} size={20} />
  <Text style={styles.menuLabel}>Caderneta</Text>
  {totalOwed > 0 && (
    <View style={styles.debtBadge}>
      <Text style={styles.debtBadgeText}>{totalOwed.toLocaleString('pt-AO')} Kz</Text>
    </View>
  )}
  <ChevronRight color={COLORS.textMuted} size={18} />
</Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background, padding: 20, paddingTop: 60 },
  title: { color: '#FFFFFF', fontSize: 22, fontWeight: '700', marginBottom: 20 },
  menu: { backgroundColor: COLORS.surface, borderRadius: 16, overflow: 'hidden' },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 16,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.background,
  },
  menuLabel: { flex: 1, color: '#FFFFFF', fontSize: 15 },

debtBadge: { backgroundColor: COLORS.accent, borderRadius: 8, paddingVertical: 3, paddingHorizontal: 8 },
debtBadgeText: { color: '#14181A', fontSize: 12, fontWeight: '700' },
});