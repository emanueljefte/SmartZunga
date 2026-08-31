// app/(tabs)/mais/relatorios.tsx

import { CATEGORY_COLORS, getCategoryIcon, getCategoryLabel } from '@/src/constants/expense-categories';
import { theme } from '@/src/constants/theme';
import {
  getExpensesByCategory,
  getGrowthPercentage,
  getTopProducts,
  getWorkingCapital,
  type Period,
} from '@/src/repositories/reports.repository';
import { router, useFocusEffect } from 'expo-router';
import { ArrowLeft, Bell, ShoppingBag, TrendingUp } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

type Summary = {
  cashReceived: number;
  totalGastos: number;
  totalExtra: number;
  netProfit: number;
  totalRetiradas: number;
  workingCapital: number;
};

type TopProduct = { productId: string; name: string; totalQuantity: number; totalRevenue: number };
type CategoryExpense = { category: string; total: number };

const PERIODS: { value: Period; label: string }[] = [
  { value: 'hoje', label: 'Hoje' },
  { value: 'semana', label: 'Esta Semana' },
  { value: 'mes', label: 'Este Mês' },
];

const EMPTY_SUMMARY: Summary = {
  cashReceived: 0, totalGastos: 0, totalExtra: 0, netProfit: 0, totalRetiradas: 0, workingCapital: 0,
};

export default function Relatorios() {
  const [period, setPeriod] = useState<Period>('semana');
  const [summary, setSummary] = useState<Summary>(EMPTY_SUMMARY);
  const [growth, setGrowth] = useState(0);
  const [topProducts, setTopProducts] = useState<TopProduct[]>([]);
  const [expensesByCategory, setExpensesByCategory] = useState<CategoryExpense[]>([]);
  const [loading, setLoading] = useState(true);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [period])
  );

  async function load() {
    setLoading(true);
    try {
      const [s, g, top, byCategory] = await Promise.all([
        getWorkingCapital(period),
        getGrowthPercentage(period),
        getTopProducts(period),
        getExpensesByCategory(period),
      ]);
      setSummary(s);
      setGrowth(g);
      setTopProducts(top);
      setExpensesByCategory(byCategory);
    } finally {
      setLoading(false);
    }
  }

  const selectedPeriodLabel = PERIODS.find((p) => p.value === period)?.label ?? 'Esta Semana';
  const maxExpenseTotal = Math.max(...expensesByCategory.map((e) => e.total), 1);

  return (
    <View style={styles.container}>
      <View style={styles.header}>
      <Pressable style={styles.headerUserBtn} onPress={() => router.back()} hitSlop={12}>
          <ArrowLeft size={22} color={theme.colors.onBackground} />
        </Pressable>
        <Text style={styles.headerBrandTitle}>
          Relatórios
        </Text>
        <Pressable style={styles.headerNotifBtn} hitSlop={10}>
          <Bell size={20} color={theme.colors.primaryFixedDim} />
        </Pressable>
      </View>
        
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.topSectionHeader}>
          <Text style={styles.pageTitle}>Desempenho</Text>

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
        </View>

        <View style={styles.heroCard}>
          <View style={styles.heroHeader}>
            <TrendingUp size={16} color={theme.colors.primary} />
            <Text style={styles.heroLabel}>DINHEIRO RECEBIDO</Text>
          </View>

          <View style={styles.heroValueRow}>
            <Text style={styles.heroValue}>Kz {summary.cashReceived.toLocaleString('pt-AO')}</Text>
            {growth !== 0 && (
              <View style={[styles.growthBadge, growth < 0 && styles.growthBadgeNegative]}>
                <Text style={[styles.growthBadgeText, growth < 0 && styles.growthBadgeTextNegative]}>
                  {growth > 0 ? '↑' : '↓'} {Math.abs(growth)}%
                </Text>
              </View>
            )}
          </View>
        </View>

        <View style={styles.metricsGrid}>
          <View style={[styles.metricCard, styles.metricCardProfit]}>
            <Text style={styles.metricLabelProfit}>LUCRO LÍQUIDO</Text>
            <Text style={styles.metricValueProfit}>Kz {summary.netProfit.toLocaleString('pt-AO')}</Text>
          </View>

          <View style={[styles.metricCard, styles.metricCardWorking]}>
            <Text style={styles.metricLabelWorking}>DINHEIRO DO NEGÓCIO</Text>
            <Text style={styles.metricValueWorking}>Kz {summary.workingCapital.toLocaleString('pt-AO')}</Text>
          </View>
        </View>

        {expensesByCategory.length > 0 && (
          <>
            <Text style={styles.sectionTitle}>Gastos por Categoria</Text>
            <View style={styles.expensesCard}>
              {expensesByCategory.map((expense) => {
                const barWidth = `${(expense.total / maxExpenseTotal) * 100}%`;
                const Icon = getCategoryIcon('gasto', expense.category);
                const color = CATEGORY_COLORS[expense.category] ?? theme.colors.tertiary;

                return (
                  <View key={expense.category} style={styles.expenseItem}>
                    <View style={styles.expenseHeader}>
                      <View style={styles.expenseLeft}>
                        <Icon size={18} color={theme.colors.onBackground} />
                        <Text style={styles.expenseCategoryName}>
                          {getCategoryLabel('gasto', expense.category)}
                        </Text>
                      </View>
                      <Text style={styles.expenseAmountText}>Kz {expense.total.toLocaleString('pt-AO')}</Text>
                    </View>

                    <View style={styles.expenseBarTrack}>
                      <View style={[styles.expenseBarFill, { width: barWidth as any, backgroundColor: color }]} />
                    </View>
                  </View>
                );
              })}
            </View>
          </>
        )}

        {topProducts.length > 0 && (
          <>
            <Text style={styles.sectionTitle}>Top Produtos</Text>
            <View style={styles.topProductsList}>
              {topProducts.map((product) => {
                const revenueInK = (product.totalRevenue / 1000).toFixed(0);
                return (
                  <View key={product.productId} style={styles.productCard}>
                    <View style={styles.productIconBox}>
                      <ShoppingBag size={20} color={theme.colors.primaryFixedDim} />
                    </View>
                    <View style={styles.productInfo}>
                      <Text style={styles.productName}>{product.name}</Text>
                      <Text style={styles.productMeta}>{product.totalQuantity} vendidos</Text>
                    </View>
                    {product.totalRevenue > Math.pow(10, 5) ? <Text style={styles.productRevenue}>Kz {revenueInK}</Text> : <Text style={styles.productRevenue}>Kz {product.totalRevenue}</Text>}
                    
                  </View>
                );
              })}
            </View>
          </>
        )}

        {!loading && expensesByCategory.length === 0 && topProducts.length === 0 && summary.cashReceived === 0 && (
          <View style={styles.emptyState}>
            <Text style={styles.emptyText}>Ainda sem movimentos neste período</Text>
          </View>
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
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: theme.spacing.marginMobile,
    paddingTop: theme.spacing.stackLg,
    paddingBottom: theme.spacing.stackMd,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.surfaceContainer,
  },
  headerUserBtn: {
    width: 38,
    height: 38,
    borderRadius: theme.rounded.full,
    backgroundColor: theme.colors.surfaceContainerLow,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerBrandTitle: {
    ...theme.typography.headlineLg,
    color: theme.colors.onBackground,
    fontSize: 22,
    fontWeight: '800',
  },
  headerBrandAccent: {
    color: theme.colors.primaryFixedDim,
  },
  headerNotifBtn: {
    opacity: 0,
    width: 38,
    height: 38,
    borderRadius: theme.rounded.full,
    backgroundColor: theme.colors.surfaceContainerLow,
    justifyContent: 'center',
    alignItems: 'center',
  },
  content: {
    paddingHorizontal: theme.spacing.marginMobile,
    paddingTop: theme.spacing.stackLg,
    paddingBottom: 40,
  },
  topSectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: theme.spacing.stackLg,
  },
  pageTitle: {
    ...theme.typography.headlineLg,
    color: theme.colors.onBackground,
    fontSize: 22,
    fontWeight: '800',
  },
  periodDropdown: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.surfaceContainerLow,
    borderRadius: theme.rounded.full,
    paddingHorizontal: 14,
    paddingVertical: 8,
    gap: 8,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
  },
  periodDropdownText: {
    ...theme.typography.labelBold,
    color: theme.colors.onBackground,
    fontSize: 13,
  },
  heroCard: {
    backgroundColor: theme.colors.surfaceContainerLowest,
    borderRadius: theme.rounded.lg,
    padding: theme.spacing.stackLg,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
    marginBottom: theme.spacing.stackMd,
  },
  heroHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
  },
  heroLabel: {
    ...theme.typography.labelBold,
    color: theme.colors.onSurfaceVariant,
    fontSize: 11,
    letterSpacing: 0.8,
  },
  heroValueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heroValue: {
    ...theme.typography.headlineLg,
    color: theme.colors.onBackground,
    fontSize: 30,
    fontWeight: '800',
  },
  growthBadge: {
    backgroundColor: 'rgba(74, 222, 128, 0.15)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: theme.rounded.full,
  },
  growthBadgeText: {
    ...theme.typography.labelBold,
    color: theme.colors.primary,
    fontSize: 12,
  },
  metricsGrid: {
    flexDirection: 'row',
    gap: theme.spacing.stackMd,
    marginBottom: theme.spacing.stackLg,
  },
  metricCard: {
    flex: 1,
    borderRadius: theme.rounded.lg,
    padding: theme.spacing.stackLg,
    borderWidth: 1,
  },
  metricCardProfit: {
    backgroundColor: theme.colors.surfaceContainerLowest,
    borderColor: theme.colors.primary,
  },
  metricLabelProfit: {
    ...theme.typography.labelBold,
    color: theme.colors.primary,
    fontSize: 11,
    letterSpacing: 0.8,
    marginBottom: 8,
  },
  metricValueProfit: {
    ...theme.typography.headlineLg,
    color: theme.colors.primary,
    fontSize: 20,
    fontWeight: '800',
  },
  metricCardWorking: {
    backgroundColor: theme.colors.surfaceContainerLowest,
    borderColor: theme.colors.tertiary,
  },
  metricLabelWorking: {
    ...theme.typography.labelBold,
    color: theme.colors.tertiary,
    fontSize: 11,
    letterSpacing: 0.8,
    marginBottom: 8,
  },
  metricValueWorking: {
    ...theme.typography.headlineLg,
    color: theme.colors.tertiary,
    fontSize: 20,
    fontWeight: '800',
  },
  sectionTitle: {
    ...theme.typography.headlineLg,
    color: theme.colors.onBackground,
    fontSize: 20,
    fontWeight: '800',
    marginBottom: theme.spacing.stackMd,
  },
  expensesCard: {
    backgroundColor: theme.colors.surfaceContainerLowest,
    borderRadius: theme.rounded.lg,
    padding: theme.spacing.stackLg,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
    marginBottom: theme.spacing.stackLg,
    gap: theme.spacing.stackLg,
  },
  expenseItem: {
    gap: theme.spacing.stackSm,
  },
  expenseHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  expenseLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  expenseCategoryName: {
    ...theme.typography.headlineMd,
    color: theme.colors.onBackground,
    fontSize: 15,
    fontWeight: '600',
  },
  expenseAmountText: {
    ...theme.typography.labelBold,
    color: theme.colors.onBackground,
    fontSize: 14,
  },
  expenseBarTrack: {
    height: 8,
    backgroundColor: theme.colors.surfaceContainerHigh,
    borderRadius: theme.rounded.full,
    overflow: 'hidden',
  },
  expenseBarFill: {
    height: '100%',
    borderRadius: theme.rounded.full,
  },
  topProductsList: {
    gap: theme.spacing.stackSm,
  },
  productCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.surfaceContainerLowest,
    borderRadius: theme.rounded.lg,
    padding: theme.spacing.stackMd,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
  },
  productIconBox: {
    width: 44,
    height: 44,
    borderRadius: theme.rounded.md,
    backgroundColor: theme.colors.surfaceContainerLow,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: theme.spacing.stackMd,
  },
  productInfo: {
    flex: 1,
  },
  productName: {
    ...theme.typography.headlineMd,
    color: theme.colors.onBackground,
    fontSize: 15,
    fontWeight: '700',
  },
  productMeta: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
    fontSize: 13,
    marginTop: 2,
  },
  productRevenue: {
    ...theme.typography.headlineLg,
    color: theme.colors.onBackground,
    fontSize: 16,
    fontWeight: '800',
  },
  periodRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
periodChip: { backgroundColor: theme.colors.surfaceContainerLow, borderRadius: 20, paddingVertical: 8, paddingHorizontal: 14 },
periodChipActive: { backgroundColor: theme.colors.primary },
periodChipText: { color: theme.colors.onSurfaceVariant, fontSize: 12, fontWeight: '600' },
periodChipTextActive: { color: theme.colors.onPrimary },
growthBadgeNegative: { backgroundColor: theme.colors.errorContainer },
growthBadgeTextNegative: { color: theme.colors.onErrorContainer },
emptyState: { alignItems: 'center', paddingVertical: 40 },
emptyText: { color: theme.colors.onSurfaceVariant, fontSize: 14 },
});