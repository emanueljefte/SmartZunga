import { ScreenHeader } from '@/src/components/ScreenHeader';
import { COLORS } from '@/src/constants/colors';
import {
  getNetProfit,
  getSalesByDay,
  getTopProducts,
  type Period
} from '@/src/repositories/reports.repository';
import { useFocusEffect } from 'expo-router';
import { TrendingUp } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

type TopProduct = { productId: string; name: string; totalQuantity: number; totalRevenue: number };
type DaySale = { day: string; total: number };

const PERIODS: { value: Period; label: string }[] = [
  { value: 'hoje', label: 'Hoje' },
  { value: 'semana', label: '7 dias' },
  { value: 'mes', label: '30 dias' },
];

export default function Relatorios() {
  const [period, setPeriod] = useState<Period>('semana');
  const [summary, setSummary] = useState({ cashReceived: 0, totalGastos: 0, totalEntradas: 0, netProfit: 0 });
  const [topProducts, setTopProducts] = useState<TopProduct[]>([]);
  const [salesByDay, setSalesByDay] = useState<DaySale[]>([]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [period])
  );

  async function load() {
    const [s, top, days] = await Promise.all([
      getNetProfit(period),
      getTopProducts(period),
      getSalesByDay(),
    ]);
    setSummary(s);
    setTopProducts(top);
    setSalesByDay(days);
  }

  const maxDayTotal = Math.max(...salesByDay.map((d) => d.total), 1);

  return (
    <ScrollView style={styles.container}contentContainerStyle={styles.content}>
      <ScreenHeader title='Relatórios' />

      <View style={styles.periodRow}>
        {PERIODS.map((p) => (
          <Pressable
            key={p.value}
            style={[styles.periodChip, period === p.value && styles.periodChipActive]}
            onPress={() => setPeriod(p.value)}
          >
            <Text style={[styles.periodChipText, period === p.value && styles.periodChipTextActive]}>
              {p.label}
            </Text>
          </Pressable>
        ))}
      </View>

      <View style={styles.summaryGrid}>
  <View style={styles.summaryCard}>
    <Text style={styles.summaryLabel}>Lucro líquido</Text>
    <Text style={[styles.summaryValue, summary.netProfit < 0 && styles.summaryValueNegative]}>
      {summary.netProfit.toLocaleString('pt-AO')} Kz
    </Text>
  </View>

  <View style={styles.summaryCardRow}>
    <View style={styles.summaryCardHalf}>
      <Text style={styles.summaryLabel}>Recebido</Text>
      <Text style={styles.summaryValueSmall}>{summary.cashReceived.toLocaleString('pt-AO')} Kz</Text>
    </View>
    <View style={styles.summaryCardHalf}>
      <Text style={styles.summaryLabel}>Gastos</Text>
      <Text style={[styles.summaryValueSmall, styles.negativeText]}>
        -{summary.totalGastos.toLocaleString('pt-AO')} Kz
      </Text>
    </View>
  </View>

  {summary.totalEntradas > 0 && (
    <View style={styles.summaryCard}>
      <Text style={styles.summaryLabel}>Recompensas</Text>
      <Text style={[styles.summaryValueSmall, styles.positiveText]}>
        +{summary.totalEntradas.toLocaleString('pt-AO')} Kz
      </Text>
    </View>
  )}
</View>

      <View style={styles.chartSection}>
        <Text style={styles.sectionTitle}>Últimos 7 dias</Text>
        <View style={styles.chart}>
          {salesByDay.map((d) => (
            <View key={d.day} style={styles.barWrapper}>
              <View style={[styles.bar, { height: Math.max((d.total / maxDayTotal) * 100, 4) }]} />
              <Text style={styles.barLabel}>
                {new Date(d.day).toLocaleDateString('pt-AO', { weekday: 'short' }).slice(0, 3)}
              </Text>
            </View>
          ))}
        </View>
      </View>

      <View style={styles.topSection}>
        <View style={styles.sectionHeader}>
          <TrendingUp color={COLORS.primary} size={18} />
          <Text style={styles.sectionTitle}>Mais vendidos</Text>
        </View>

        {topProducts.length === 0 ? (
          <Text style={styles.emptyText}>Sem vendas neste período</Text>
        ) : (
          topProducts.map((p, i) => (
            <View key={p.productId} style={styles.topRow}>
              <Text style={styles.topRank}>{i + 1}</Text>
              <View style={styles.topInfo}>
                <Text style={styles.topName}>{p.name}</Text>
                <Text style={styles.topMeta}>{p.totalQuantity} vendidos</Text>
              </View>
              <Text style={styles.topRevenue}>{p.totalRevenue.toLocaleString('pt-AO')} Kz</Text>
            </View>
          ))
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: 20, gap: 16, paddingBottom: 40 },
  title: { color: '#FFFFFF', fontSize: 22, fontWeight: '700' },
  periodRow: { flexDirection: 'row', gap: 8 },
  periodChip: { flex: 1, backgroundColor: COLORS.surface, borderRadius: 10, paddingVertical: 10, alignItems: 'center' },
  periodChipActive: { backgroundColor: COLORS.primary },
  periodChipText: { color: '#8A8A8A', fontSize: 13, fontWeight: '600' },
  periodChipTextActive: { color: '#FFFFFF' },
  summaryGrid: { gap: 10 },
  summaryCard: { backgroundColor: COLORS.surface, borderRadius: 16, padding: 18 },
  summaryCardRow: { flexDirection: 'row', gap: 10 },
  summaryCardHalf: { flex: 1, backgroundColor: COLORS.surface, borderRadius: 16, padding: 16 },
  summaryLabel: { color: '#8A8A8A', fontSize: 13 },
  summaryValue: { color: '#FFFFFF', fontSize: 28, fontWeight: '700', marginTop: 4 },
  summaryValueSmall: { color: '#FFFFFF', fontSize: 18, fontWeight: '700', marginTop: 4 },
  chartSection: { backgroundColor: COLORS.surface, borderRadius: 16, padding: 18 },
  sectionTitle: { color: '#FFFFFF', fontSize: 15, fontWeight: '600', marginBottom: 12 },
  chart: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', height: 120 },
  barWrapper: { alignItems: 'center', gap: 6, flex: 1 },
  bar: { width: 18, backgroundColor: COLORS.primary, borderRadius: 4 },
  barLabel: { color: '#8A8A8A', fontSize: 11, textTransform: 'capitalize' },
  topSection: { backgroundColor: COLORS.surface, borderRadius: 16, padding: 18 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  emptyText: { color: '#8A8A8A', fontSize: 13, fontStyle: 'italic' },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderTopWidth: 1, borderTopColor: COLORS.background },
  topRank: { color: '#8A8A8A', fontSize: 14, fontWeight: '700', width: 16 },
  topInfo: { flex: 1 },
  topName: { color: '#FFFFFF', fontSize: 14, fontWeight: '500' },
  topMeta: { color: '#8A8A8A', fontSize: 12, marginTop: 2 },
  topRevenue: { color: COLORS.primary, fontSize: 14, fontWeight: '700' },
  summaryValueNegative: { color: COLORS.primary },
negativeText: { color: COLORS.primary },
positiveText: { color: COLORS.primary },
});