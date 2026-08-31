import { AvatarInitials } from '@/src/components/AvatarInitials';
import { CATEGORIES_BY_TYPE, getCategoryIcon, getCategoryLabel, TYPE_LABELS, type ExpenseType } from '@/src/constants/expense-categories';
import { theme } from '@/src/constants/theme';
import { db } from '@/src/db/client';
import { ExpenseRepository } from '@/src/repositories/expense.repository';
import { getWorkingCapital } from '@/src/repositories/reports.repository';
import { getSettingValue } from '@/src/repositories/settings.repository';
import { router, useFocusEffect } from 'expo-router';
import { ArrowDownCircle, ArrowUpCircle, Plus, RotateCw, Wallet } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

const expenseRepo = new ExpenseRepository(db);
const QUICK_CATEGORIES = CATEGORIES_BY_TYPE.gasto;

type RecentExpense = { id: string; type: ExpenseType; category: string; description: string | null; amount: number; createdAt: Date };

export default function Gastos() {
  const [businessName, setBusinessName] = useState('SmartZunga');
  const [todayTotals, setTodayTotals] = useState<Record<string, number>>({});
  const [capital, setCapital] = useState({ netProfit: 0, totalRetiradas: 0, workingCapital: 0 });
  const [recent, setRecent] = useState<RecentExpense[]>([]);
  const [todayOutflow, setTodayOutflow] = useState({ negocio: 0, casa: 0 });
  const [todayExtra, setTodayExtra] = useState(0);


  const load = useCallback(async () => {
    const [biz, totals, cap, recentList, outflow, extraTotal] = await Promise.all([
      getSettingValue('business_name'),
      expenseRepo.getTodayTotalsByCategory('gasto'),
      getWorkingCapital('hoje'),
      expenseRepo.getTodayRecent(),
      expenseRepo.getTodayTotalsByAllOutflowTypes(),
      expenseRepo.getTodayTotalByType('extra'),
    ]);
    if (biz) setBusinessName(biz);
    setTodayTotals(totals);
    setCapital(cap);
    setRecent(recentList);
    setTodayOutflow(outflow);
    setTodayExtra(extraTotal);
  }, []);


  useFocusEffect(useCallback(() => { load(); }, [load]));

  const grandTotal = todayOutflow.negocio + todayOutflow.casa;

  return (
    <View style={styles.container}>
      <View style={styles.profileHeader}>
        <View style={styles.profileRow}>
          <AvatarInitials name={businessName} size={40} />
          <Text style={styles.appName}>{businessName}</Text>
        </View>
        <Pressable style={styles.reloadBtn} onPress={load} hitSlop={12}>
          <RotateCw size={20} color={theme.colors.primary} />
        </Pressable>
      </View>

      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.capitalCard}>
          <Wallet size={20} color={theme.colors.tertiary} />
          <View style={styles.capitalInfo}>
            <Text style={styles.capitalLabel}>Dinheiro do Negócio</Text>
            <Text style={styles.capitalValue}>{capital.workingCapital.toLocaleString('pt-AO')} Kz</Text>
            {capital.totalRetiradas > 0 && (
              <Text style={styles.capitalHint}>
                Ganhaste {capital.netProfit.toLocaleString('pt-AO')} Kz, levaste {capital.totalRetiradas.toLocaleString('pt-AO')} Kz para casa
              </Text>
            )}
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Gastos de Hoje</Text>
          <View style={styles.totalCard}>
            <View style={styles.totalAccentIndicator} />
            <View style={styles.totalInfo}>
              <Text style={styles.totalLabel}>Total Gasto</Text>
              <Text style={styles.totalValue}>{grandTotal.toLocaleString('pt-AO')} Kz</Text>
            </View>
          </View>

          <View style={styles.splitRow}>
            <View style={styles.splitItem}>
              <Text style={styles.splitLabel}>Negócio</Text>
              <Text style={styles.splitValue}>{todayOutflow.negocio.toLocaleString('pt-AO')} Kz</Text>
            </View>
            <View style={styles.splitDivider} />
            <View style={styles.splitItem}>
              <Text style={styles.splitLabel}>Casa</Text>
              <Text style={[styles.splitValue, styles.splitValueCasa]}>{todayOutflow.casa.toLocaleString('pt-AO')} Kz</Text>
            </View>
          </View>
        </View>

        <View style={styles.section}>
          <View style={styles.summaryStrip}>
            <View style={styles.summaryStripItem}>
              <ArrowDownCircle size={16} color={theme.colors.error} />
              <Text style={styles.summaryStripValue}>{grandTotal.toLocaleString('pt-AO')} Kz</Text>
              <Text style={styles.summaryStripLabel}>Saiu</Text>
            </View>
            <View style={styles.summaryStripItem}>
              <ArrowUpCircle size={16} color={theme.colors.secondary} />
              <Text style={[styles.summaryStripValue, styles.summaryStripValuePositive]}>{todayExtra.toLocaleString('pt-AO')} Kz</Text>
              <Text style={styles.summaryStripLabel}>Entrou (Extra)</Text>
            </View>
          </View>
          <Text style={styles.sectionTitle}>Movimentos de Hoje</Text>
          {recent.length === 0 ? (
            <Text style={styles.emptyText}>Ainda não registaste nada hoje</Text>
          ) : (
            recent.map((item) => {
              const Icon = getCategoryIcon(item.type, item.category);
              const isOutflow = item.type !== 'extra';
              return (
                <View key={item.id} style={styles.recentRow}>
                  <View style={styles.recentIconWrap}>
                    <Icon size={16} color={theme.colors.onSurface} />
                  </View>
                  <View style={styles.recentInfo}>
                    <Text style={styles.recentLabel}>{getCategoryLabel(item.type, item.category)}</Text>
                    <Text style={styles.recentMeta}>{TYPE_LABELS[item.type]}</Text>
                  </View>
                  <Text style={[styles.recentAmount, !isOutflow && styles.recentAmountPositive]}>
                    {isOutflow ? '-' : '+'}{item.amount.toLocaleString('pt-AO')} Kz
                  </Text>
                </View>
              );
            })
          )}
        </View>
      </ScrollView>

      <Pressable style={styles.fab} onPress={() => router.push('/(tabs)/gastos/novo')}>
        <Plus size={24} color={theme.colors.onPrimary} />
        <Text style={styles.ctaButtonText}>Registar no Caixa</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.background },
  profileHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingTop: 60, paddingBottom: 16 },
  profileRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  appName: { color: theme.colors.onBackground, fontSize: 17, fontWeight: '700' },
  reloadBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  content: { paddingHorizontal: 20, paddingBottom: 100, gap: 20 },
  capitalCard: {
    flexDirection: 'row', gap: 12, alignItems: 'flex-start',
    backgroundColor: theme.colors.surfaceContainerLow, borderRadius: 16, padding: 16,
    borderWidth: 1, borderColor: theme.colors.outlineVariant,
  },
  capitalInfo: { flex: 1 },
  capitalLabel: { color: theme.colors.onSurfaceVariant, fontSize: 13 },
  capitalValue: { color: theme.colors.onSurface, fontSize: 22, fontWeight: '700', marginTop: 2 },
  capitalHint: { color: theme.colors.onSurfaceVariant, fontSize: 12, marginTop: 4 },
  section: { gap: 10 },
  sectionTitle: { color: theme.colors.onSurface, fontSize: 15, fontWeight: '700' },
  gridContainer: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  categoryCard: {
    width: '31%', backgroundColor: theme.colors.surfaceContainerLow, borderRadius: 14,
    padding: 12, alignItems: 'center', gap: 6,
  },
  iconCircle: { width: 40, height: 40, borderRadius: 20, backgroundColor: theme.colors.primary, alignItems: 'center', justifyContent: 'center' },
  categoryName: { color: theme.colors.onSurface, fontSize: 11, fontWeight: '600', textAlign: 'center' },
  categorySubtext: { color: theme.colors.onSurfaceVariant, fontSize: 11 },
  grandTotalText: { color: theme.colors.onSurfaceVariant, fontSize: 13, textAlign: 'right' },
  emptyText: { color: theme.colors.onSurfaceVariant, fontSize: 13, fontStyle: 'italic' },
  recentRow: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: theme.colors.surfaceContainerLow, borderRadius: 12, padding: 12, marginBottom: 8 },
  recentIconWrap: { width: 32, height: 32, borderRadius: 16, backgroundColor: theme.colors.surfaceContainerHigh, alignItems: 'center', justifyContent: 'center' },
  recentInfo: { flex: 1 },
  recentLabel: { color: theme.colors.onSurface, fontSize: 13, fontWeight: '500' },
  recentMeta: { color: theme.colors.onSurfaceVariant, fontSize: 11, marginTop: 1 },
  recentAmount: { color: theme.colors.error, fontSize: 13, fontWeight: '700' },
  recentAmountPositive: { color: theme.colors.secondary },
  fab: {
    position: 'absolute', right: 20, bottom: 24, height: 56, borderRadius: 28,
    backgroundColor: theme.colors.primary, alignItems: 'center', justifyContent: 'center', elevation: 4, flexDirection: 'row', paddingHorizontal: 12, gap: 6
  },
  summaryStrip: { flexDirection: 'row', gap: 10, marginBottom: 16 },
summaryStripItem: { flex: 1, backgroundColor: theme.colors.surfaceContainerLow, borderRadius: 12, padding: 12, alignItems: 'center', gap: 4 },
summaryStripValue: { color: theme.colors.error, fontSize: 16, fontWeight: '700' },
summaryStripValuePositive: { color: theme.colors.secondary },
summaryStripLabel: { color: theme.colors.onSurfaceVariant, fontSize: 11 },
totalCard: {
  flexDirection: 'row',
  alignItems: 'center',
  backgroundColor: theme.colors.surfaceContainerLow,
  borderRadius: 16,
  padding: 16,
  overflow: 'hidden',
},
totalAccentIndicator: {
  width: 4,
  height: '100%',
  backgroundColor: theme.colors.error,
  borderRadius: 2,
  marginRight: 14,
},
totalInfo: {
  flex: 1,
},
totalLabel: {
  color: theme.colors.onSurfaceVariant,
  fontSize: 13,
},
totalValue: {
  color: theme.colors.onSurface,
  fontSize: 24,
  fontWeight: '700',
  marginTop: 2,
},
splitRow: {
  flexDirection: 'row',
  backgroundColor: theme.colors.surfaceContainerLow,
  borderRadius: 12,
  marginTop: 10,
  paddingVertical: 12,
},
splitItem: {
  flex: 1,
  alignItems: 'center',
},
splitDivider: {
  width: 1,
  backgroundColor: theme.colors.outlineVariant,
},
splitLabel: {
  color: theme.colors.onSurfaceVariant,
  fontSize: 12,
},
splitValue: {
  color: theme.colors.error,
  fontSize: 15,
  fontWeight: '700',
  marginTop: 4,
},
splitValueCasa: {
  color: theme.colors.tertiary,
},
ctaButtonText: {
    ...theme.typography.mobileAction,
    color: theme.colors.onPrimary,
  },
});