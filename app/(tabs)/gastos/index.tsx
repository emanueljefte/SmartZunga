import { ScreenHeader } from '@/src/components/ScreenHeader';
import { COLORS } from '@/src/constants/colors';
import { getCategoryIcon, getCategoryLabel } from '@/src/constants/expense-categories';
import { db } from '@/src/db/client';
import { ExpenseRepository } from '@/src/repositories/expense.repository';
import { getWorkingCapital } from '@/src/repositories/reports.repository';
import { router, useFocusEffect } from 'expo-router';
import { Gift, Home, Plus, TrendingDown, Wallet } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

const expenseRepo = new ExpenseRepository(db);

type Expense = { id: string; type: 'gasto' | 'entrada' | 'retirada_pessoal'; category: string; description: string | null; amount: number; createdAt: Date };
type Filter = 'todos' | 'gasto' | 'entrada' | 'retirada_pessoal';

const TYPE_CONFIG = {
  gasto: { icon: TrendingDown, color: COLORS.danger, label: 'Gasto do negócio' },
  entrada: { icon: Gift, color: COLORS.primary, label: 'Entrada' },
  retirada_pessoal: { icon: Home, color: COLORS.accent, label: 'Retirada para casa' },
} as const;

export default function Gastos() {
  const [items, setItems] = useState<Expense[]>([]);
  const [filter, setFilter] = useState<Filter>('todos');
  const [capital, setCapital] = useState({ netProfit: 0, totalRetiradas: 0, workingCapital: 0 });

  useFocusEffect(
    useCallback(() => {
      expenseRepo.findAll().then(setItems);
      getWorkingCapital('mes').then(setCapital);
    }, [])
  );

  const filtered = items.filter((i) => filter === 'todos' || i.type === filter);
  const totalGastos = items.filter((i) => i.type === 'gasto').reduce((sum, i) => sum + i.amount, 0);
  const totalEntradas = items.filter((i) => i.type === 'entrada').reduce((sum, i) => sum + i.amount, 0);

  return (
    <View style={styles.container}>
      <ScreenHeader title="Gastos e Entradas" />

      <View style={styles.capitalCard}>
        <Text style={styles.capitalLabel}>Capital de giro (este mês)</Text>
        <Text style={styles.capitalValue}>{capital.workingCapital.toLocaleString('pt-AO')} Kz</Text>
        <Text style={styles.capitalHint}>
          Lucro de {capital.netProfit.toLocaleString('pt-AO')} Kz, menos {capital.totalRetiradas.toLocaleString('pt-AO')} Kz levados para casa
        </Text>
      </View>

      <View style={styles.summaryRow}>
        <View style={styles.summaryCard}>
          <TrendingDown color={COLORS.danger} size={16} />
          <Text style={styles.summaryLabel}>Gastos</Text>
          <Text style={styles.summaryValue}>{totalGastos.toLocaleString('pt-AO')} Kz</Text>
        </View>
        <View style={styles.summaryCard}>
          <Gift color={COLORS.primary} size={16} />
          <Text style={styles.summaryLabel}>Entradas</Text>
          <Text style={styles.summaryValue}>{totalEntradas.toLocaleString('pt-AO')} Kz</Text>
        </View>
      </View>

      <View style={styles.actionsRow}>
        <Pressable style={[styles.actionBtn, { borderColor: COLORS.danger }]} onPress={() => router.push('/(tabs)/gastos/novo?type=gasto')}>
          <TrendingDown color={COLORS.danger} size={18} />
          <Text style={styles.actionBtnText}>Gasto do negócio</Text>
        </Pressable>
        <Pressable style={[styles.actionBtn, { borderColor: COLORS.accent }]} onPress={() => router.push('/(tabs)/gastos/novo?type=retirada_pessoal')}>
          <Home color={COLORS.accent} size={18} />
          <Text style={styles.actionBtnText}>Levar para casa</Text>
        </Pressable>
      </View>

      <View style={styles.filterRow}>
        {(['todos', 'gasto', 'retirada_pessoal', 'entrada'] as Filter[]).map((f) => (
          <Pressable
            key={f}
            style={[styles.filterChip, filter === f && styles.filterChipActive]}
            onPress={() => setFilter(f)}
          >
            <Text style={[styles.filterChipText, filter === f && styles.filterChipTextActive]}>
              {f === 'todos' ? 'Todos' : TYPE_CONFIG[f].label}
            </Text>
          </Pressable>
        ))}
      </View>

      {filtered.length === 0 ? (
        <View style={styles.empty}>
          <Wallet color={COLORS.textMuted} size={40} />
          <Text style={styles.emptyText}>Nada registado ainda</Text>
        </View>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          renderItem={({ item }) => {
            const config = TYPE_CONFIG[item.type];
            const CategoryIcon = getCategoryIcon(item.type, item.category);
            const isOutflow = item.type !== 'entrada';
            return (
              <View style={styles.row}>
                <View style={[styles.iconWrap, { backgroundColor: `${config.color}1F` }]}>
                  <CategoryIcon color={config.color} size={16} />
                </View>
                <View style={styles.rowInfo}>
                  <Text style={styles.rowDescription}>
                    {getCategoryLabel(item.type, item.category)}
                    {item.description ? ` — ${item.description}` : ''}
                  </Text>
                  <Text style={styles.rowDate}>
                    {new Date(item.createdAt).toLocaleDateString('pt-AO', { day: '2-digit', month: 'short' })}
                  </Text>
                </View>
                <Text style={[styles.rowAmount, { color: isOutflow ? config.color : COLORS.primary }]}>
                  {isOutflow ? '-' : '+'}{item.amount.toLocaleString('pt-AO')} Kz
                </Text>
              </View>
            );
          }}
        />
      )}
      <Pressable style={styles.fab} onPress={() => router.push('/(tabs)/gastos/novo')}>
        <Plus color="#FFFFFF" size={24} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  summaryRow: { flexDirection: 'row', gap: 10, paddingHorizontal: 20 },
  summaryCard: { flex: 1, backgroundColor: COLORS.surface, borderRadius: 12, padding: 14, gap: 4 },
  summaryLabel: { color: '#8A8A8A', fontSize: 12, marginTop: 2 },
  summaryValue: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  icon: { width: 34, height: 34, borderRadius: 17, backgroundColor: 'rgba(254,44,85,0.12)', alignItems: 'center', justifyContent: 'center' },
  iconRecompensa: { backgroundColor: 'rgba(24,119,242,0.12)' },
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
  container: { flex: 1, backgroundColor: COLORS.background },
  capitalCard: { backgroundColor: COLORS.surface, borderRadius: 16, padding: 18, marginHorizontal: 20, marginVertical: 20 },
  capitalLabel: { color: COLORS.textMuted, fontSize: 13 },
  capitalValue: { color: COLORS.accent, fontSize: 28, fontWeight: '700', marginTop: 4 },
  capitalHint: { color: COLORS.textMuted, fontSize: 12, marginTop: 6 },
  actionsRow: { flexDirection: 'row', gap: 10, paddingHorizontal: 20, marginTop: 14 },
  actionBtn: { flex: 1, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.surface, borderRadius: 12, borderWidth: 1, paddingVertical: 12 },
  actionBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },
  filterRow: { flexDirection: 'row', gap: 8, paddingHorizontal: 20, paddingTop: 16, flexWrap: 'wrap' },
  filterChip: { backgroundColor: COLORS.surface, borderRadius: 20, paddingVertical: 8, paddingHorizontal: 14 },
  filterChipActive: { backgroundColor: COLORS.primary },
  filterChipText: { color: COLORS.textMuted, fontSize: 12 },
  filterChipTextActive: { color: '#FFFFFF', fontWeight: '600' },
  list: { padding: 20, gap: 10 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  emptyText: { color: COLORS.textMuted, fontSize: 15 },
  row: { backgroundColor: COLORS.surface, borderRadius: 12, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconWrap: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  rowInfo: { flex: 1 },
  rowDescription: { color: '#FFFFFF', fontSize: 14, fontWeight: '500' },
  rowDate: { color: COLORS.textMuted, fontSize: 12, marginTop: 2 },
  rowAmount: { fontSize: 14, fontWeight: '700' },
});