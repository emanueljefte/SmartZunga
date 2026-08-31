import { AvatarInitials } from "@/src/components/AvatarInitials";
import { CallSupplierModal } from "@/src/components/CallSupplierModal";
import { Skeleton } from "@/src/components/Skeleton";
import { SkeletonList } from "@/src/components/SkeletonList";
import theme from "@/src/constants/theme";
import { db } from "@/src/db/client";
import { getLastInvoiceItems, getRecentTransactions, getTodaySummary, getTotalReceivable, RecentTransaction } from "@/src/repositories/dashboard.repository";
import { InventoryRepository } from "@/src/repositories/inventory.repository";
import { getNetProfit } from "@/src/repositories/reports.repository";
import { SavingsRepository } from "@/src/repositories/savings.repository";
import { getProfilePhoto, getSettingValue } from "@/src/repositories/settings.repository";
import { getSyncStatus, SyncStatus } from "@/src/services/sync-status.service";
import { router, useFocusEffect } from "expo-router";
import { BookOpen, CloudCheck, CloudOff, Gift, HomeIcon, Phone, PlusCircle, RotateCcw, ShoppingBag, TrendingUp, Truck, Wallet } from "lucide-react-native";
import { useCallback, useEffect, useRef, useState } from "react";
import { Animated, NativeScrollEvent, NativeSyntheticEvent, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";

const inventoryRepo = new InventoryRepository(db)
const savingsRepo = new SavingsRepository(db);

export default function Home() {
  const [summary, setSummary] = useState({ totalSold: 0, invoiceCount: 0, cashReceived: 0, });
  const [refreshing, setRefreshing] = useState(false);
  const [callModalProduct, setCallModalProduct] = useState<any | null>(null);
  const [receivable, setReceivable] = useState(0);
  const [lastSale, setLastSale] = useState<{ invoiceId: string; items: any[] } | null>(null);
  const [restockAlerts, setRestockAlerts] = useState<any[]>([]);
  const [netProfit, setNetProfit] = useState(0);
  const [savingGoal, setSavingGoal] = useState<{ title: string; targetAmount: number; currentAmount: number; percentage: number } | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('no_account');
  const [recentTransactions, setRecentTransactions] = useState<RecentTransaction[]>([]);
  const [businessName, setBusinessName] = useState('SmartZunga');
  // Estado + valor animado para o botão fixo
  const [footerVisible, setFooterVisible] = useState(true);
  const footerTranslateY = useRef(new Animated.Value(0)).current;
  const lastScrollY = useRef(0);
  const [initialLoading, setInitialLoading] = useState(true);
  const [phase1Loading, setPhase1Loading] = useState(true);
  const [phase2Loading, setPhase2Loading] = useState(true);
  const [profilePhoto, setProfilePhoto] = useState<string | null>(null);

  // useFocusEffect garante atualização constante ao retornar ao ecrã
  useFocusEffect(
    useCallback(() => {
      load();
    }, [])
  );

  useEffect(() => {
    Animated.timing(footerTranslateY, {
      toValue: footerVisible ? 0 : 100,
      duration: 200,
      useNativeDriver: true,
    }).start();
  }, [footerVisible]);

  async function load() {
    try {
      const biz = await getSettingValue('business_name');
      if (biz) setBusinessName(biz);

      // Fase 1 — o que aparece sem scroll: métricas + lucro
      const [s, profit, photo] = await Promise.all([getTodaySummary(), getNetProfit('hoje'), getProfilePhoto()]);
      setSummary(s);
      setNetProfit(profit.netProfit);
      setPhase1Loading(false);
      setProfilePhoto(photo)

      // Fase 2 — resto, não bloqueia o que já foi mostrado
      const [restock, rec, last, goal, sync, recent] = await Promise.all([
        inventoryRepo.getProductsNeedingRestock(),
        getTotalReceivable(),
        getLastInvoiceItems(),
        savingsRepo.getGoalProgress(),
        getSyncStatus(),
        getRecentTransactions(5),
      ]);
      setRestockAlerts(restock);
      setReceivable(rec);
      setLastSale(last);
      setSavingGoal(goal);
      setSyncStatus(sync);
      setRecentTransactions(recent);
      setPhase2Loading(false);
    } catch (err) {
      console.log('Erro ao carregar dados do dashboard:', err);
      setPhase1Loading(false);
      setPhase2Loading(false);
    }
  }

  async function onRefresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  // Threshold de 10px evita o botão "tremer" com pequenas oscilações do
  // scroll (ex: o bounce do iOS no topo da lista) — só reage a gestos reais.
  function handleScroll(event: NativeSyntheticEvent<NativeScrollEvent>) {
    const currentY = event.nativeEvent.contentOffset.y;
    const delta = currentY - lastScrollY.current;

    if (Math.abs(delta) > 10) {
      setFooterVisible(delta < 0 || currentY < 50); // sobe = mostra; perto do topo = sempre mostra
      lastScrollY.current = currentY;
    }
  }

  function handleRepeatSale() {
    if (!lastSale) return;
    router.push({
      pathname: '/(tabs)/faturas/novo',
      params: { repeatFrom: lastSale.invoiceId },
    });
  }

  return (
    <View style={styles.screen}>
      {/* 1. Bar de Sincronização / Offline no Topo */}
      {syncStatus !== 'no_account' && (
        <View style={styles.syncBar}>
          {syncStatus === 'synced' ? (
            <CloudCheck size={16} color={theme.colors.onSurfaceVariant} />
          ) : (
            <CloudOff size={16} color={theme.colors.error} />
          )}
          <Text style={styles.syncText}>{syncStatus === 'synced' ? 'Sincronizado' : 'Sem ligação'}</Text>
        </View>
      )}
      {/* 2. Header do Utilizador */}
      <View style={styles.header}>
        <View style={styles.userInfo}>
          <AvatarInitials name={businessName} photoUri={profilePhoto} size={40} />
          <Text style={styles.headerTitle}>{businessName}</Text>
        </View>
        <Pressable onPress={onRefresh} hitSlop={12} style={styles.refreshBtn}>
          <RotateCcw size={20} color={theme.colors.primary} />
        </Pressable>
      </View>
      <ScrollView
      keyboardShouldPersistTaps="handled"
        style={styles.container}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        onScroll={handleScroll}
        scrollEventThrottle={16}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={theme.colors.primary}
          />
        }
      >
        {/* 3. Métricas Principais (Ganhos de Hoje & Lucro Real) */}
        <View style={styles.metricsRow}>
          {phase1Loading ? (
            <>
              <View style={styles.metricCard}>
                <Skeleton width="70%" height={12} borderRadius={4} />
                <Skeleton width="90%" height={28} borderRadius={6} style={{ marginTop: 10 }} />
              </View>
              <View style={styles.metricCard}>
                <Skeleton width="70%" height={12} borderRadius={4} />
                <Skeleton width="90%" height={28} borderRadius={6} style={{ marginTop: 10 }} />
              </View>
            </>
          ) : (
            <>
              <View style={styles.metricCard}>
                <View style={styles.metricHeader}>
                  <Text style={styles.metricLabel}>Recebido Hoje</Text>
                  <TrendingUp size={18} color={theme.colors.primary} />
                </View>
                <Text style={styles.metricValue}>
                  {summary.cashReceived.toLocaleString('pt-AO')}
                  <Text style={styles.currencySymbol}> Kz</Text>
                </Text>
              </View>

              <View style={styles.metricCard}>
                <View style={styles.metricHeader}>
                  <Text style={styles.metricLabel}>Lucro Real</Text>
                  <Wallet size={18} color={theme.colors.secondary} />
                </View>
                <Text style={styles.metricValue}>
                  {netProfit.toLocaleString('pt-AO')}
                  <Text style={styles.currencySymbol}> Kz</Text>
                </Text>
              </View>
            </>
          )}

          {netProfit === summary.cashReceived && summary.cashReceived > 0 && (
            <Text style={styles.metricHint}>
              Ainda sem custo de produto registado nas vendas de hoje
            </Text>
          )}

        </View>
        {/* 4. Card Opcional: Tens a Receber (Caderneta) */}
        {phase2Loading ? (
          <Skeleton width="100%" height={64} borderRadius={12} style={{ marginBottom: theme.spacing.stackLg }} />
        ) : (
          receivable > 0 && (
            <Pressable
              style={styles.receivableCard}
              onPress={() => router.push('/(tabs)/mais/caderneta')}
            >
              <BookOpen color={theme.colors.tertiary} size={22} />
              <View style={styles.receivableInfo}>
                <Text style={styles.receivableLabel}>Tens a receber na Caderneta</Text>
                <Text style={styles.receivableValue}>
                  {receivable.toLocaleString('pt-AO')} Kz
                </Text>
              </View>
            </Pressable>
          )
        )}

        {/* 5. Meta de Poupança */}
        {savingGoal && (
          <View style={styles.goalCard}>
            <Text style={styles.goalTitle}>Meta de Poupança</Text>
            <Text style={styles.goalSubtitle}>
              {savingGoal.title} — {savingGoal.percentage}%
            </Text>
            <View style={styles.progressBarTrack}>
              <View style={[styles.progressBarFill, { width: `${savingGoal.percentage}%` }]} />
            </View>
          </View>
        )}

        {/* 6. Repetir Última Venda (Ação Rápida) */}
        {!phase2Loading && lastSale && lastSale.items.length > 0 && (
          <Pressable style={styles.repeatBtn} onPress={handleRepeatSale}>
            <RotateCcw color={theme.colors.primary} size={18} />
            <Text style={styles.repeatBtnText}>Repetir Última Venda</Text>
          </Pressable>
        )}

        {/* 7. Alertas de Reposição de Stock */}
        {phase2Loading ? (
          <View style={styles.sectionContainer}>
            <Skeleton width={120} height={16} borderRadius={4} style={{ marginBottom: 10 }} />
            <Skeleton width="100%" height={56} borderRadius={12} style={{ marginBottom: 8 }} />
            <Skeleton width="100%" height={56} borderRadius={12} />
          </View>
        ) : (
          restockAlerts.length > 0 && (
            <View style={styles.sectionContainer}>
              <Text style={styles.sectionTitle}>Avisos de Stock</Text>
              {restockAlerts.map((item) => (
                <View key={item.id} style={styles.alertItem}>
                  <Pressable
                    style={styles.alertItemInfo}
                    onPress={() => router.push(`/(tabs)/estoque/produto/${item.id}`)}
                  >
                    <Text style={styles.alertItemName}>{item.name}</Text>
                    <Text style={styles.alertItemStock}>
                      {item.daysLeft < 1
                        ? 'Acaba hoje ou amanhã'
                        : `Acaba em ~${Math.round(item.daysLeft)} dias`}
                    </Text>
                  </Pressable>
                  <Pressable
                    style={styles.callIconBtn}
                    onPress={() => setCallModalProduct(item)}
                    hitSlop={8}
                  >
                    <Phone color={theme.colors.primary} size={18} />
                  </Pressable>
                </View>
              ))}
            </View>
          )
        )}

        {/* 8. Lista de Últimas Vendas */}
        <View style={styles.sectionContainer}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Últimas Movimentações</Text>
            <Pressable onPress={() => router.push('/(tabs)/faturas')}>
              <Text style={styles.seeAllText}>Ver tudo</Text>
            </Pressable>
          </View>

          {phase2Loading ? (
            <SkeletonList count={4} />
          ) : recentTransactions.length === 0 ? (
            <Text>Ainda sem movimentações registadas hoje</Text>
          ) : (
            recentTransactions.map((t) => {
              const isPositive = t.kind === 'venda' || t.kind === 'entrada';
              const Icon = t.kind === 'venda' ? ShoppingBag : t.kind === 'gasto' ? Truck : t.kind === 'retirada' ? HomeIcon : Gift;

              return (
                <View key={t.id} style={styles.transactionCard}>
                  <View style={styles.iconCircle}>
                    <Icon size={20} color={isPositive ? theme.colors.primary : theme.colors.tertiary} />
                  </View>
                  <View style={styles.transactionDetails}>
                    <Text style={styles.transactionTitle}>{t.label}</Text>
                    <Text style={styles.transactionTime}>
                      {t.createdAt.toLocaleDateString('pt-AO', { day: '2-digit', month: 'short' })}
                    </Text>
                  </View>
                  <Text style={[styles.transactionAmount, { color: isPositive ? theme.colors.secondary : theme.colors.error }]}>
                    {isPositive ? '+' : '-'}{t.amount.toLocaleString('pt-AO')} Kz
                  </Text>
                </View>
              );
            })
          )}
        </View>
      </ScrollView>
      {/* 9. Botão de Ação Principal */}
      <Animated.View style={[styles.footerBar, { transform: [{ translateY: footerTranslateY }] }]}>
        <Pressable style={styles.ctaButton} onPress={() => router.push('/(tabs)/faturas/novo')}>
          <PlusCircle color={theme.colors.onPrimary} size={22} />
          <Text style={styles.ctaButtonText}>Registar Venda</Text>
        </Pressable>
      </Animated.View>

      {/* Modal de Fornecedor mantido */}
      {callModalProduct && (
        <CallSupplierModal
          visible={!!callModalProduct}
          productId={callModalProduct?.id ?? null}
          productName={callModalProduct?.name}
          onClose={() => setCallModalProduct(null)}
        />
      )}
    </View>
  );
}


const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: theme.colors.background,
    paddingTop: 26
  },
  syncBar: {
    height: 32,
    backgroundColor: theme.colors.surfaceContainerLow,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacing.stackSm,
  },
  syncText: {
    ...theme.typography.labelBold,
    color: theme.colors.onSurfaceVariant,
    fontSize: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: theme.spacing.marginMobile,
    paddingVertical: theme.spacing.stackMd,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.surfaceContainer,
  },
  userInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.stackSm,
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: theme.rounded.full,
  },
  headerTitle: {
    ...theme.typography.headlineMd,
    color: theme.colors.primary,
  },
  refreshBtn: {
    padding: theme.spacing.stackSm,
  },
  container: {
    flex: 1,
  },
  content: {
    paddingHorizontal: theme.spacing.marginMobile,
    paddingTop: theme.spacing.stackLg,
    paddingBottom: 100, // Espaço seguro para o botão fixo no rodapé
  },
  metricsRow: {
    flexDirection: 'row',
    gap: theme.spacing.gutter,
    marginBottom: theme.spacing.stackLg,
  },
  metricCard: {
    flex: 1,
    backgroundColor: theme.colors.surfaceContainerLowest,
    padding: theme.spacing.stackMd,
    borderRadius: theme.rounded.default,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
  },
  metricHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: theme.spacing.stackSm,
  },
  metricLabel: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
    fontSize: 14,
  },
  metricValue: {
    ...theme.typography.headlineLg,
    color: theme.colors.onBackground,
  },
  currencySymbol: {
    ...theme.typography.bodyMd,
    fontWeight: '700',
  },
  receivableCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.surfaceContainerLow,
    padding: theme.spacing.stackMd,
    borderRadius: theme.rounded.default,
    marginBottom: theme.spacing.stackLg,
    gap: theme.spacing.stackMd,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
  },
  receivableInfo: {
    flex: 1,
  },
  receivableLabel: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
  },
  receivableValue: {
    ...theme.typography.headlineMd,
    color: theme.colors.tertiary,
  },
  goalCard: {
    marginBottom: theme.spacing.stackLg,
  },
  goalTitle: {
    ...theme.typography.headlineMd,
    color: theme.colors.onBackground,
  },
  goalSubtitle: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
    marginBottom: theme.spacing.stackSm,
  },
  progressBarTrack: {
    height: 8,
    backgroundColor: theme.colors.surfaceContainerHigh,
    borderRadius: theme.rounded.full,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: theme.colors.primary,
  },
  repeatBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.surfaceContainer,
    paddingVertical: theme.spacing.stackSm,
    paddingHorizontal: theme.spacing.stackMd,
    borderRadius: theme.rounded.default,
    marginBottom: theme.spacing.stackLg,
    gap: theme.spacing.stackSm,
  },
  repeatBtnText: {
    ...theme.typography.labelBold,
    color: theme.colors.primary,
  },
  sectionContainer: {
    marginBottom: theme.spacing.stackLg,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: theme.spacing.stackMd,
  },
  sectionTitle: {
    ...theme.typography.headlineMd,
    color: theme.colors.onBackground,
  },
  seeAllText: {
    ...theme.typography.labelBold,
    color: theme.colors.primary,
  },
  transactionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: theme.spacing.stackSm,
    marginBottom: theme.spacing.stackSm,
  },
  iconCircle: {
    width: 44,
    height: 44,
    borderRadius: theme.rounded.full,
    backgroundColor: theme.colors.surfaceContainerLow,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: theme.spacing.stackMd,
  },
  transactionDetails: {
    flex: 1,
  },
  transactionTitle: {
    ...theme.typography.labelBold,
    fontSize: 16,
    color: theme.colors.onBackground,
  },
  transactionTime: {
    ...theme.typography.bodyMd,
    fontSize: 13,
    color: theme.colors.onSurfaceVariant,
  },
  transactionAmount: {
    ...theme.typography.headlineMd,
    fontSize: 16,
  },
  alertItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: theme.colors.surfaceContainerLow,
    padding: theme.spacing.stackMd,
    borderRadius: theme.rounded.default,
    marginBottom: theme.spacing.stackSm,
  },
  alertItemInfo: {
    flex: 1,
  },
  alertItemName: {
    ...theme.typography.labelBold,
    color: theme.colors.onBackground,
  },
  alertItemStock: {
    ...theme.typography.bodyMd,
    color: theme.colors.error,
    fontSize: 13,
  },
  callIconBtn: {
    padding: theme.spacing.stackSm,
  },
  footerBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: theme.spacing.marginMobile,
    paddingVertical: theme.spacing.stackMd,
    backgroundColor: theme.colors.background,
  },
  ctaButton: {
    height: 56,
    backgroundColor: theme.colors.primary,
    borderRadius: theme.rounded.md,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: theme.spacing.stackSm,
  },
  ctaButtonText: {
    ...theme.typography.mobileAction,
    color: theme.colors.onPrimary,
  },
  metricHint: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      marginBottom: theme.spacing.stackLg * 1.5,
    },
});