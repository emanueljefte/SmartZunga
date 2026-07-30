import { ScreenHeader } from '@/src/components/ScreenHeader';
import { COLORS } from '@/src/constants/colors';
import { db } from '@/src/db/client';
import { ExpenseRepository } from '@/src/repositories/expense.repository';
import { router, useFocusEffect } from 'expo-router';
import { Gift, Plus, TrendingDown, Wallet } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

const expenseRepo = new ExpenseRepository(db);

type Expense = { id: string; type: 'gasto' | 'entrada'; description: string; amount: number; createdAt: Date };
type Filter = 'todos' | 'gasto' | 'entrada';

export default function Gastos() {
  const [items, setItems] = useState<Expense[]>([]);
  const [filter, setFilter] = useState<Filter>('todos');

  useFocusEffect(
    useCallback(() => {
      expenseRepo.findAll().then(setItems);
    }, [])
  );

  const filtered = items.filter((i) => filter === 'todos' || i.type === filter);
  const totalGastos = items.filter((i) => i.type === 'gasto').reduce((sum, i) => sum + i.amount, 0);
  const totalRecompensas = items.filter((i) => i.type === 'entrada').reduce((sum, i) => sum + i.amount, 0);

  return (
    <View style={styles.container}>
      <ScreenHeader title="Gastos e Entradas" />

      <View style={styles.summaryRow}>
        <View style={styles.summaryCard}>
          <TrendingDown color={COLORS.danger} size={16} />
          <Text style={styles.summaryLabel}>Gastos</Text>
          <Text style={styles.summaryValue}>{totalGastos.toLocaleString('pt-AO')} Kz</Text>
        </View>
        <View style={styles.summaryCard}>
          <Gift color={COLORS.primary} size={16} />
          <Text style={styles.summaryLabel}>Entradas</Text>
          <Text style={styles.summaryValue}>{totalRecompensas.toLocaleString('pt-AO')} Kz</Text>
        </View>
      </View>

      <View style={styles.filterRow}>
        {(['todos', 'gasto', 'recompensa'] as Filter[]).map((f) => (
          <Pressable
            key={f}
            style={[styles.filterChip, filter === f && styles.filterChipActive]}
            onPress={() => setFilter(f)}
          >
            <Text style={[styles.filterChipText, filter === f && styles.filterChipTextActive]}>
              {f === 'todos' ? 'Todos' : f === 'gasto' ? 'Gastos' : 'Entradas'}
            </Text>
          </Pressable>
        ))}
      </View>

      {filtered.length === 0 ? (
        <View style={styles.empty}>
          <Wallet color="#8A8A8A" size={40} />
          <Text style={styles.emptyText}>Nada registado ainda</Text>
        </View>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          renderItem={({ item }) => (
            <View style={styles.row}>
              <View style={[styles.icon, item.type === 'entrada' && styles.iconRecompensa]}>
                {item.type === 'gasto' ? (
                  <TrendingDown color={COLORS.danger} size={16} />
                ) : (
                  <Gift color="#1877F2" size={16} />
                )}
              </View>
              <View style={styles.rowInfo}>
                <Text style={styles.rowDescription}>{item.description}</Text>
                <Text style={styles.rowDate}>
                  {new Date(item.createdAt).toLocaleDateString('pt-AO', { day: '2-digit', month: 'short' })}
                </Text>
              </View>
              <Text style={[styles.rowAmount, item.type === 'entrada' && styles.rowAmountPositive]}>
                {item.type === 'gasto' ? '-' : '+'}{item.amount.toLocaleString('pt-AO')} Kz
              </Text>
            </View>
          )}
        />
      )}

      <Pressable style={styles.fab} onPress={() => router.push('/(tabs)/gastos/novo')}>
        <Plus color="#FFFFFF" size={24} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  summaryRow: { flexDirection: 'row', gap: 10, paddingHorizontal: 20 },
  summaryCard: { flex: 1, backgroundColor: COLORS.surface, borderRadius: 12, padding: 14, gap: 4 },
  summaryLabel: { color: '#8A8A8A', fontSize: 12, marginTop: 2 },
  summaryValue: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  filterRow: { flexDirection: 'row', gap: 8, paddingHorizontal: 20, paddingTop: 14 },
  filterChip: { backgroundColor: COLORS.surface, borderRadius: 20, paddingVertical: 8, paddingHorizontal: 16 },
  filterChipActive: { backgroundColor: COLORS.primary },
  filterChipText: { color: '#8A8A8A', fontSize: 13 },
  filterChipTextActive: { color: '#FFFFFF', fontWeight: '600' },
  list: { padding: 20, gap: 10, paddingBottom: 100 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  emptyText: { color: '#8A8A8A', fontSize: 15 },
  row: { backgroundColor: COLORS.surface, borderRadius: 12, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 },
  icon: { width: 34, height: 34, borderRadius: 17, backgroundColor: 'rgba(254,44,85,0.12)', alignItems: 'center', justifyContent: 'center' },
  iconRecompensa: { backgroundColor: 'rgba(24,119,242,0.12)' },
  rowInfo: { flex: 1 },
  rowDescription: { color: '#FFFFFF', fontSize: 14, fontWeight: '500' },
  rowDate: { color: '#8A8A8A', fontSize: 12, marginTop: 2 },
  rowAmount: { color: COLORS.danger, fontSize: 14, fontWeight: '700' },
  rowAmountPositive: { color: COLORS.primary },
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 24,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
  },
});