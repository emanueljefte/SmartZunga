import { AlertConfig, AppAlertModal } from '@/src/components/AppAlertModal';
import { AvatarInitials } from '@/src/components/AvatarInitials';
import { UndoToast } from '@/src/components/UndoToast';
import {
  getCategoryIcon,
  getCategoryLabel,
  TYPE_LABELS,
  type ExpenseType,
} from '@/src/constants/expense-categories';
import { theme } from '@/src/constants/theme';
import { db } from '@/src/db/client';
import { ExpenseRepository } from '@/src/repositories/expense.repository';
import { getPeriodRange, getSalesReceivedByDay, getWorkingCapital, type PeriodType } from '@/src/repositories/reports.repository';
import { getSettingValue } from '@/src/repositories/settings.repository';
import { openWhatsApp } from '@/src/utils/whatsapp';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router, useFocusEffect } from 'expo-router';
import ReanimatedSwipeable from 'react-native-gesture-handler/ReanimatedSwipeable';
import {
  ArrowDownCircle,
  ArrowUpCircle,
  Eye,
  EyeOff,
  MessageCircle,
  Pencil,
  Plus,
  Receipt,
  RotateCw,
  Trash2,
  TrendingDown,
  Wallet,
} from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const expenseRepo = new ExpenseRepository(db);

const FILTERS: { value: PeriodType; label: string }[] = [
  { value: 'hoje', label: 'Hoje' },
  { value: 'semana', label: 'Semana' },
  { value: 'mes', label: 'Mês' },
  { value: 'tudo', label: 'Tudo' },
];

type RecentExpense = {
  id: string;
  type: ExpenseType;
  category: string;
  description: string | null;
  amount: number;
  createdAt: Date;
};

export default function Gastos() {
  const insets = useSafeAreaInsets();

  const [businessName, setBusinessName] = useState('SmartZunga');
  const [capital, setCapital] = useState({ netProfit: 0, totalRetiradas: 0, workingCapital: 0 });
  const [totalCash, setTotalCash] = useState(0);
  const [recent, setRecent] = useState<RecentExpense[]>([]);
  const [filter, setFilter] = useState<PeriodType>('hoje');
  const [salesByDay, setSalesByDay] = useState<{ day: string; sales: number; debts: number }[]>([]);
  const [todayOutflow, setTodayOutflow] = useState({ negocio: 0, casa: 0 });
  const [todayExtra, setTodayExtra] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [hideBalance, setHideBalance] = useState(false);
  // Apagar com "Desfazer": o movimento sai da lista já, mas só é apagado quando o aviso expira.
  const pendingDel = useRef<RecentExpense | null>(null);
  const swipeRefs = useRef<Record<string, { close: () => void } | null>>({});
  const [undoItem, setUndoItem] = useState<RecentExpense | null>(null);

  useEffect(() => {
    AsyncStorage.getItem('caixa_hide_balance')
      .then((v) => setHideBalance(v === '1'))
      .catch(() => {});
  }, []);

  const toggleHide = () => {
    setHideBalance((h) => {
      AsyncStorage.setItem('caixa_hide_balance', h ? '0' : '1').catch(() => {});
      return !h;
    });
  };

  const commitDelete = useCallback(async () => {
    const it = pendingDel.current;
    pendingDel.current = null;
    setUndoItem(null);
    if (it) {
      try {
        await expenseRepo.delete(it.id);
      } catch {
        // volta a aparecer no próximo carregamento
      }
    }
  }, []);

  const deleteWithUndo = async (item: RecentExpense) => {
    await commitDelete(); // se havia outro pendente, apaga-o já
    pendingDel.current = item;
    setRecent((l) => l.filter((x) => x.id !== item.id));
    setUndoItem(item);
  };

  const undoDeletion = () => {
    const it = pendingDel.current;
    pendingDel.current = null;
    setUndoItem(null);
    if (it) setRecent((l) => [...l, it].sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt)));
  };

  // Estado para controlar o modal de alerta customizado (ex: confirmação de exclusão)
  const [alertConfig, setAlertConfig] = useState<AlertConfig>({
    visible: false,
    title: '',
    message: '',
  });

  const showAlert = (
    title: string,
    message: string,
    type: 'success' | 'warning' | 'danger' | 'info' = 'info',
    confirmText = 'OK',
    onConfirm?: () => void,
    showCancel = false,
    cancelText = 'Cancelar',
    onCancel?: () => void
  ) => {
    setAlertConfig({
      visible: true,
      title,
      message,
      type,
      showCancel,
      confirmText,
      cancelText,
      onConfirm: () => {
        setAlertConfig((prev) => ({ ...prev, visible: false }));
        if (onConfirm) onConfirm();
      },
      onCancel: () => {
        setAlertConfig((prev) => ({ ...prev, visible: false }));
        if (onCancel) onCancel();
      },
    });
  };

  // Função para executar a eliminação do registo com confirmação
  const handleDeleteExpense = (item: RecentExpense) => {
    showAlert(
      'Eliminar Registo',
      `Tens a certeza que queres eliminar "${getCategoryLabel(item.type, item.category)}" de ${item.amount.toLocaleString('pt-AO')} Kz?`,
      'danger',
      'Sim, Eliminar',
      async () => {
        try {
          await expenseRepo.delete(item.id);
          load();
        } catch {
          showAlert('Erro', 'Não foi possível eliminar o movimento.', 'danger');
        }
      },
      true,
      'Cancelar',
      () => {
        setAlertConfig((prev) => ({ ...prev, visible: false }));
      }
    );
  };

  // Função de Edição direta
  const handleEditExpense = (item: RecentExpense) => {
    router.push({
      pathname: '/(tabs)/gastos/novo',
      params: { id: item.id },
    });
  };

  const load = useCallback(async () => {
    setRefreshing(true);
    try {
      if (pendingDel.current) await commitDelete();
      const { startDate, endDate } = getPeriodRange(filter);
      const [biz, cap, capAll, list, sales] = await Promise.all([
        getSettingValue('business_name'),
        getWorkingCapital('hoje'),
        getWorkingCapital('tudo'),
        expenseRepo.getByRange(startDate, endDate),
        getSalesReceivedByDay(startDate, endDate),
      ]);

      if (biz) setBusinessName(biz);
      setCapital(cap);
      setTotalCash(capAll.workingCapital);
      setRecent(list);
      setSalesByDay(sales);
      setTodayOutflow({
        negocio: list.filter((e) => e.type === 'gasto').reduce((t, e) => t + e.amount, 0),
        casa: list.filter((e) => e.type === 'retirada_pessoal').reduce((t, e) => t + e.amount, 0),
      });
      setTodayExtra(list.filter((e) => e.type === 'extra').reduce((t, e) => t + e.amount, 0));
    } catch (e) {
      console.error(e);
    } finally {
      setRefreshing(false);
    }
  }, [filter, commitDelete]);

  useFocusEffect(
    useCallback(() => {
      load();
      return () => {
        commitDelete();
      };
    }, [load, commitDelete])
  );

  const renderInflow = (key: string, label: string, amount: number, border: boolean) => (
    <View key={key} style={[styles.recentRow, border && styles.recentRowBorder]}>
      <View style={[styles.recentIconWrap, styles.recentIconInflow]}>
        <ArrowUpCircle size={18} color="#2e7d32" />
      </View>
      <View style={styles.recentInfo}>
        <Text style={styles.recentLabel}>{label}</Text>
      </View>
      <Text style={[styles.rowAmount, styles.recentAmountPositive]}>+{amount.toLocaleString('pt-AO')} Kz</Text>
    </View>
  );

  const renderExpenseRow = (item: RecentExpense, isLast: boolean) => {
    const Icon = getCategoryIcon(item.type, item.category);
    const isOutflow = item.type !== 'extra';
    return (
      <ReanimatedSwipeable
        key={item.id}
        overshootRight={false}
        rightThreshold={60}
        renderRightActions={() => (
          <View style={styles.swipeDel}>
            <Trash2 size={20} color="#fff" />
            <Text style={styles.swipeDelText}>Apagar</Text>
          </View>
        )}
        ref={(r) => {
          swipeRefs.current[item.id] = r;
        }}
        onSwipeableOpen={() => {
          swipeRefs.current[item.id]?.close();
          deleteWithUndo(item);
        }}
      >
        <Pressable
          onPress={() => handleEditExpense(item)}
          style={({ pressed }) => [
            styles.recentRow,
            !isLast && styles.recentRowBorder,
            { backgroundColor: theme.colors.surfaceContainerLowest },
            pressed && { opacity: 0.85 },
          ]}
        >
          <View style={[styles.recentIconWrap, isOutflow ? styles.recentIconOutflow : styles.recentIconInflow]}>
            <Icon size={18} color={isOutflow ? theme.colors.error : '#2e7d32'} />
          </View>
          <View style={styles.recentInfo}>
            <Text style={styles.recentLabel}>{getCategoryLabel(item.type, item.category)}</Text>
            <Text style={styles.recentMeta} numberOfLines={1}>
              {TYPE_LABELS[item.type]}
              {item.description ? ` • ${item.description}` : ''}
            </Text>
          </View>
          <Text style={[styles.rowAmount, !isOutflow && styles.recentAmountPositive]}>
            {isOutflow ? '-' : '+'}{item.amount.toLocaleString('pt-AO')} Kz
          </Text>
        </Pressable>
      </ReanimatedSwipeable>
    );
  };

  // Agrupa por dia: vendas recebidas + movimentos, do mais recente para o mais antigo.
  const groups = (() => {
    const pad = (n: number) => String(n).padStart(2, '0');
    const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const map = new Map<string, { day: string; sales: number; debts: number; items: RecentExpense[] }>();
    const get = (day: string) => {
      if (!map.has(day)) map.set(day, { day, sales: 0, debts: 0, items: [] });
      return map.get(day)!;
    };
    for (const e of recent) get(dayKey(new Date(e.createdAt))).items.push(e);
    for (const r of salesByDay) {
      if (r.sales <= 0 && r.debts <= 0) continue;
      const g = get(r.day);
      g.sales = r.sales;
      g.debts = r.debts;
    }

    const today = new Date();
    const yesterday = new Date();
    yesterday.setDate(today.getDate() - 1);
    const months = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
    const labelOf = (day: string) => {
      if (day === dayKey(today)) return 'Hoje';
      if (day === dayKey(yesterday)) return 'Ontem';
      const [y, m, d] = day.split('-').map(Number);
      return `${d} ${months[m - 1]}${y !== today.getFullYear() ? ` ${y}` : ''}`;
    };
    return [...map.values()]
      .sort((a, b) => (a.day < b.day ? 1 : -1))
      .map((g) => ({ ...g, label: labelOf(g.day) }));
  })();

  const grandTotal = todayOutflow.negocio + todayOutflow.casa;

  const sendStatement = () => {
    const n = (v: number) => `${v.toLocaleString('pt-AO')} Kz`;
    const lines: string[] = [`*Extrato · ${businessName}*`, `Período: ${FILTERS.find((f) => f.value === filter)?.label ?? ''}`, ''];
    for (const g of groups) {
      lines.push(`*${g.label}*`);
      if (g.sales > 0) lines.push(`+ Vendas recebidas: ${n(g.sales)}`);
      if (g.debts > 0) lines.push(`+ Pagamentos de caderneta: ${n(g.debts)}`);
      for (const e of g.items) {
        lines.push(`${e.type === 'extra' ? '+' : '-'} ${getCategoryLabel(e.type, e.category)}: ${n(e.amount)}`);
      }
      lines.push('');
      if (lines.length > 70) {
        lines.push('…');
        break;
      }
    }
    lines.push(`Saídas: ${n(grandTotal)}`, `Entradas extra: ${n(todayExtra)}`);
    openWhatsApp(null, lines.join('\n'));
  };

  return (
    <View style={styles.container}>
      {/* Header com Safe Area real */}
      <View style={[styles.profileHeader, { paddingTop: Math.max(insets.top, 16) + 4 }]}>
        <View style={styles.profileRow}>
          <AvatarInitials name={businessName} size={38} />
          <View>
            <Text style={styles.headerSubtitle}>Gestão de Caixa</Text>
            <Text style={styles.appName}>{businessName}</Text>
          </View>
        </View>

        <Pressable
          style={({ pressed }) => [styles.reloadBtn, pressed && styles.btnPressed]}
          onPress={load}
          hitSlop={12}
          disabled={refreshing}
        >
          {refreshing ? (
            <ActivityIndicator size="small" color={theme.colors.primary} />
          ) : (
            <RotateCw size={18} color={theme.colors.onBackground} />
          )}
        </Pressable>
      </View>

      <ScrollView
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} colors={[theme.colors.primary]} />}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom, 20) + 90 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* Card: Capital / Dinheiro do Negócio */}
        <View style={styles.capitalCard}>
          <View style={styles.capitalHeader}>
            <View style={styles.walletIconWrap}>
              <Wallet size={20} color={theme.colors.primary} />
            </View>
            <Text style={styles.capitalLabel}>Dinheiro do Negócio</Text>
            <Pressable onPress={toggleHide} hitSlop={12} style={{ marginLeft: 'auto' }} accessibilityLabel={hideBalance ? 'Mostrar saldo' : 'Esconder saldo'}>
              {hideBalance ? (
                <EyeOff size={20} color={theme.colors.onSurfaceVariant} />
              ) : (
                <Eye size={20} color={theme.colors.onSurfaceVariant} />
              )}
            </Pressable>
          </View>

          <Text style={styles.capitalValue}>
            {hideBalance ? '••••••' : `${totalCash.toLocaleString('pt-AO')} Kz`}
          </Text>

          {!hideBalance && capital.totalRetiradas > 0 && (
            <View style={styles.capitalHintBadge}>
              <Text style={styles.capitalHintText}>
                Hoje · Lucro: <Text style={styles.boldText}>{capital.netProfit.toLocaleString('pt-AO')} Kz</Text> • Retiradas: <Text style={styles.boldText}>{capital.totalRetiradas.toLocaleString('pt-AO')} Kz</Text>
              </Text>
            </View>
          )}
        </View>

        {/* Filtro de período: Resumo e Movimentos seguem a escolha */}
        <View style={styles.filterRow}>
          {FILTERS.map((f) => (
            <Pressable
              key={f.value}
              style={[styles.filterChip, filter === f.value && styles.filterChipActive]}
              onPress={() => setFilter(f.value)}
            >
              <Text style={[styles.filterChipText, filter === f.value && styles.filterChipTextActive]}>
                {f.label}
              </Text>
            </Pressable>
          ))}
        </View>

        {/* Secção: Gastos de Hoje */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Resumo</Text>

          {/* Card Total Gasto */}
          <View style={styles.totalCard}>
            <View style={styles.totalHeader}>
              <View style={styles.totalIconWrap}>
                <TrendingDown size={20} color={theme.colors.error} />
              </View>
              <Text style={styles.totalLabel}>Total Gasto</Text>
            </View>
            <Text style={styles.totalValue}>{grandTotal.toLocaleString('pt-AO')} Kz</Text>

            {/* Split Negócio vs Casa */}
            <View style={styles.splitRow}>
              <View style={styles.splitItem}>
                <Text style={styles.splitLabel}>Negócio</Text>
                <Text style={styles.splitValue}>
                  {todayOutflow.negocio.toLocaleString('pt-AO')} Kz
                </Text>
              </View>

              <View style={styles.splitDivider} />

              <View style={styles.splitItem}>
                <Text style={styles.splitLabel}>Casa / Pessoal</Text>
                <Text style={[styles.splitValue, styles.splitValueCasa]}>
                  {todayOutflow.casa.toLocaleString('pt-AO')} Kz
                </Text>
              </View>
            </View>
          </View>

          {/* Faixas de Fluxo (Saiu / Entrou Extra) */}
          <View style={styles.summaryGrid}>
            <View style={[styles.summaryCard, styles.summaryCardOutflow]}>
              <View style={styles.summaryHeader}>
                <ArrowDownCircle size={18} color={theme.colors.error} />
                <Text style={styles.summaryLabel}>Total Saídas</Text>
              </View>
              <Text style={styles.summaryValueOutflow}>
                {grandTotal.toLocaleString('pt-AO')} Kz
              </Text>
            </View>

            <View style={[styles.summaryCard, styles.summaryCardInflow]}>
              <View style={styles.summaryHeader}>
                <ArrowUpCircle size={18} color="#2e7d32" />
                <Text style={styles.summaryLabel}>Entrada Extra</Text>
              </View>
              <Text style={styles.summaryValueInflow}>
                +{todayExtra.toLocaleString('pt-AO')} Kz
              </Text>
            </View>
          </View>
        </View>

        {/* Secção: Movimentos Recentes com Botões de Ação na Linha */}
        <View style={styles.section}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>Movimentos</Text>
            {groups.length > 0 && (
              <Pressable style={styles.sendBtn} onPress={sendStatement} hitSlop={8}>
                <MessageCircle size={14} color="#fff" />
                <Text style={styles.sendBtnText}>Enviar</Text>
              </Pressable>
            )}
          </View>

          {groups.length === 0 ? (
            <View style={styles.emptyCard}>
              <Receipt size={32} color={theme.colors.outline} />
              <Text style={styles.emptyTitle}>Sem registos neste período</Text>
              <Text style={styles.emptySubtext}>
                Toca no botão abaixo para adicionar saídas do caixa ou entradas extras.
              </Text>
            </View>
          ) : (
            groups.map((g) => (
              <View key={g.day} style={{ gap: 6 }}>
                <Text style={styles.dayHeader}>{g.label}</Text>
                <View style={styles.recentListCard}>
                  {g.sales > 0 && renderInflow(`${g.day}-s`, 'Vendas recebidas', g.sales, g.debts > 0 || g.items.length > 0)}
                  {g.debts > 0 && renderInflow(`${g.day}-d`, 'Pagamentos de caderneta', g.debts, g.items.length > 0)}
                  {g.items.map((item, index) => renderExpenseRow(item, index === g.items.length - 1))}
                </View>
              </View>
            ))
          )}
        </View>
      </ScrollView>

      {/* FAB: Registar no Caixa */}
      <Pressable
        style={({ pressed }) => [styles.fab, pressed && styles.btnPressed]}
        onPress={() => router.push('/(tabs)/gastos/novo')}
      >
        <Plus size={22} color={theme.colors.onPrimary} />
        <Text style={styles.ctaButtonText}>Registar no Caixa</Text>
      </Pressable>

      {undoItem && (
        <UndoToast
          key={undoItem.id}
          visible
          message="Movimento apagado"
          onUndo={undoDeletion}
          onExpire={async () => {
            await commitDelete();
            load();
          }}
          style={{ bottom: Math.max(insets.bottom, 20) + 76 }}
        />
      )}

      {/* Alerta Customizado AppAlertModal */}
      <AppAlertModal
        visible={alertConfig.visible}
        title={alertConfig.title}
        message={alertConfig.message}
        type={alertConfig.type}
        confirmText={alertConfig.confirmText}
        cancelText={alertConfig.cancelText}
        showCancel={alertConfig.showCancel}
        onConfirm={alertConfig.onConfirm}
        onCancel={() => {
          setAlertConfig((prev) => ({ ...prev, visible: false }));
          if (alertConfig.onCancel) {
            alertConfig.onCancel();
          }
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  profileHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  headerSubtitle: {
    fontSize: 11,
    fontWeight: '600',
    color: theme.colors.primary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  appName: {
    color: theme.colors.onBackground,
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  reloadBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: theme.colors.surfaceContainerLow ?? '#f2f2f7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    paddingHorizontal: 16,
    paddingTop: 8,
    gap: 20,
  },
  capitalCard: {
    backgroundColor: theme.colors.surfaceContainerLowest ?? '#ffffff',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant ?? 'rgba(0,0,0,0.06)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 1,
  },
  capitalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  walletIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: theme.colors.surfaceContainerLow ?? '#f0f4f8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  capitalLabel: {
    color: theme.colors.onSurfaceVariant,
    fontSize: 13,
    fontWeight: '600',
  },
  capitalValue: {
    color: theme.colors.onSurface,
    fontSize: 26,
    fontWeight: '800',
    marginTop: 6,
    letterSpacing: -0.5,
  },
  capitalHintBadge: {
    marginTop: 10,
    backgroundColor: theme.colors.surfaceContainerLow ?? '#f7f7f8',
    borderRadius: 8,
    paddingVertical: 6,
    paddingHorizontal: 10,
    alignSelf: 'flex-start',
  },
  capitalHintText: {
    color: theme.colors.onSurfaceVariant,
    fontSize: 12,
  },
  boldText: {
    fontWeight: '700',
    color: theme.colors.onSurface,
  },
  section: {
    gap: 12,
  },
  filterRow: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  filterChip: {
    backgroundColor: theme.colors.surfaceContainerLow,
    borderRadius: theme.rounded.full,
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
  },
  filterChipActive: { backgroundColor: theme.colors.primary, borderColor: theme.colors.primary },
  filterChipText: { color: theme.colors.onSurfaceVariant, fontSize: 13, fontWeight: '600' },
  filterChipTextActive: { color: theme.colors.onPrimary },
  dayHeader: { fontSize: 13, fontWeight: '700', color: theme.colors.onSurfaceVariant, marginTop: 4 },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionTitle: {
    color: theme.colors.onSurface,
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  badgeCount: {
    fontSize: 12,
    color: theme.colors.onSurfaceVariant,
    backgroundColor: theme.colors.surfaceContainerLow ?? '#f2f2f7',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
    fontWeight: '500',
  },
  totalCard: {
    backgroundColor: theme.colors.surfaceContainerLowest ?? '#ffffff',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant ?? 'rgba(0,0,0,0.06)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 1,
  },
  totalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  totalIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: '#FFEBEE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  totalLabel: {
    color: theme.colors.onSurfaceVariant,
    fontSize: 13,
    fontWeight: '600',
  },
  totalValue: {
    color: theme.colors.error,
    fontSize: 24,
    fontWeight: '800',
    marginTop: 4,
    letterSpacing: -0.5,
  },
  splitRow: {
    flexDirection: 'row',
    backgroundColor: theme.colors.surfaceContainerLow ?? '#f8f8fa',
    borderRadius: 12,
    marginTop: 14,
    paddingVertical: 10,
  },
  splitItem: {
    flex: 1,
    alignItems: 'center',
  },
  splitDivider: {
    width: 1,
    backgroundColor: theme.colors.outlineVariant ?? '#e5e5ea',
  },
  splitLabel: {
    color: theme.colors.onSurfaceVariant,
    fontSize: 12,
    fontWeight: '500',
  },
  splitValue: {
    color: theme.colors.onSurface,
    fontSize: 15,
    fontWeight: '700',
    marginTop: 2,
  },
  splitValueCasa: {
    color: theme.colors.tertiary ?? '#e65100',
  },
  summaryGrid: {
    flexDirection: 'row',
    gap: 10,
  },
  summaryCard: {
    flex: 1,
    backgroundColor: theme.colors.surfaceContainerLowest ?? '#ffffff',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant ?? 'rgba(0,0,0,0.06)',
    gap: 4,
  },
  summaryCardOutflow: {
    backgroundColor: '#FFF8F8',
  },
  summaryCardInflow: {
    backgroundColor: '#F4FBF7',
  },
  summaryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  summaryLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: theme.colors.onSurfaceVariant,
  },
  summaryValueOutflow: {
    fontSize: 16,
    fontWeight: '700',
    color: theme.colors.error,
  },
  summaryValueInflow: {
    fontSize: 16,
    fontWeight: '700',
    color: '#2e7d32',
  },
  recentListCard: {
    backgroundColor: theme.colors.surfaceContainerLowest ?? '#ffffff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant ?? 'rgba(0,0,0,0.06)',
    overflow: 'hidden',
  },
  recentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
  },
  recentRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.outlineVariant ?? '#f0f0f2',
  },
  recentIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recentIconOutflow: {
    backgroundColor: '#FFEBEE',
  },
  recentIconInflow: {
    backgroundColor: '#E8F5E9',
  },
  recentInfo: {
    flex: 1,
  },
  recentLabel: {
    color: theme.colors.onSurface,
    fontSize: 13,
    fontWeight: '600',
  },
  recentMeta: {
    color: theme.colors.onSurfaceVariant,
    fontSize: 11,
    marginTop: 1,
  },
  recentAmount: {
    fontSize: 13,
    fontWeight: '700',
    marginTop: 2,
    color: theme.colors.error,
  },
  rowAmount: {
    fontSize: 14,
    fontWeight: '800',
    color: theme.colors.error,
  },
  swipeDel: {
    width: 90,
    backgroundColor: theme.colors.error,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  swipeDelText: { color: '#fff', fontSize: 11, fontWeight: '800' },
  sendBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#25D366',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
  },
  sendBtnText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  recentAmountPositive: {
    color: '#2e7d32',
  },
  inlineActionRow: {
    flexDirection: 'row',
    gap: 4,
    alignItems: 'center',
  },
  actionIconBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: theme.colors.surfaceContainerLow ?? '#f2f2f7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteIconBtn: {
    backgroundColor: theme.colors.errorContainer ?? '#ffebee',
  },
  emptyCard: {
    backgroundColor: theme.colors.surfaceContainerLowest ?? '#ffffff',
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant ?? 'rgba(0,0,0,0.06)',
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: theme.colors.onSurface,
    marginTop: 4,
  },
  emptySubtext: {
    fontSize: 13,
    color: theme.colors.onSurfaceVariant,
    textAlign: 'center',
    paddingHorizontal: 16,
  },
  fab: {
    position: 'absolute',
    right: 16,
    bottom: 24,
    height: 52,
    borderRadius: 26,
    backgroundColor: theme.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    paddingHorizontal: 20,
    gap: 8,
    shadowColor: theme.colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 4,
  },
  ctaButtonText: {
    color: theme.colors.onPrimary,
    fontSize: 15,
    fontWeight: '700',
  },
  btnPressed: {
    opacity: 0.85,
    transform: [{ scale: 0.97 }],
  },
});