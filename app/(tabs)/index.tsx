import { AvatarInitials } from "@/src/components/AvatarInitials";
import { CallSupplierModal } from "@/src/components/CallSupplierModal";
import { DayStories } from "@/src/components/DayStories";
import { Skeleton } from "@/src/components/Skeleton";
import { SkeletonList } from "@/src/components/SkeletonList";
import theme from "@/src/constants/theme";
import { db } from "@/src/db/client";
import {
  BatchRepository,
  BatchSummary,
} from "@/src/repositories/batch.repository";
import {
  getLastInvoiceItems,
  getRecentTransactions,
  getTodaySummary,
  getTotalReceivable,
  RecentTransaction,
} from "@/src/repositories/dashboard.repository";
import { InventoryRepository } from "@/src/repositories/inventory.repository";
import { getSalesProfit } from "@/src/repositories/reports.repository";
import { SavingsRepository } from "@/src/repositories/savings.repository";
import {
  getProfilePhoto,
  getSettingValue,
} from "@/src/repositories/settings.repository";
import { getSyncStatus, SyncStatus } from "@/src/services/sync-status.service";
import { router, useFocusEffect } from "expo-router";
import {
  AlertCircle,
  BookOpen,
  ChevronRight,
  CloudCheck,
  CloudOff,
  Gift,
  HomeIcon,
  Phone,
  PlusCircle,
  RotateCcw,
  ShoppingBag,
  TrendingDown,
  TrendingUp,
  Truck,
  Wallet,
  X,
} from "lucide-react-native";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Animated,
  Modal,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const inventoryRepo = new InventoryRepository(db);
const savingsRepo = new SavingsRepository(db);

export default function Home() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();

  // Dimensões & Responsividade
  const isSmallScreen = width < 360;
  const isTablet = width >= 768;
  const contentMaxWidth = isTablet ? 720 : "100%";

  const [summary, setSummary] = useState({
    totalSold: 0,
    invoiceCount: 0,
    cashReceived: 0,
  });
  const [refreshing, setRefreshing] = useState(false);
  const [storiesOpen, setStoriesOpen] = useState(false);
  const [callModalProduct, setCallModalProduct] = useState<any | null>(null);
  const [receivable, setReceivable] = useState(0);
  const [lastSale, setLastSale] = useState<{
    invoiceId: string;
    items: any[];
  } | null>(null);
  const [restockAlerts, setRestockAlerts] = useState<any[]>([]);
  const [savingGoal, setSavingGoal] = useState<{
    title: string;
    targetAmount: number;
    currentAmount: number;
    percentage: number;
  } | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>("no_account");
  const [recentTransactions, setRecentTransactions] = useState<
    RecentTransaction[]
  >([]);
  const [businessName, setBusinessName] = useState("SmartZunga");
  const [footerVisible, setFooterVisible] = useState(true);
  const footerTranslateY = useRef(new Animated.Value(0)).current;
  const lastScrollY = useRef(0);
  const [salesProfit, setSalesProfit] = useState(0);
  const [costOfGoods, setCostOfGoods] = useState(0);
  const [soldCost, setSoldCost] = useState(0);
  const [batchCost, setBatchCost] = useState(0);
  const [businessExpenses, setBusinessExpenses] = useState(0);
  const [phase1Loading, setPhase1Loading] = useState(true);
  const [phase2Loading, setPhase2Loading] = useState(true);
  const [profilePhoto, setProfilePhoto] = useState<string | null>(null);

  // Estados para os Modais Explicativos dos Cards
  const [staleBatches, setStaleBatches] = useState<BatchSummary[]>([]);
  const [openBatches, setOpenBatches] = useState<BatchSummary[]>([]);
  const [activeModal, setActiveModal] = useState<"received" | "profit" | null>(
    null,
  );

  useFocusEffect(
    useCallback(() => {
      load();
    }, []),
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
      const biz = await getSettingValue("business_name");
      if (biz) setBusinessName(biz);

      // Fase 1 — Métricas + Lucro detalhado + foto
      const [s, salesData, photo] = await Promise.all([
        getTodaySummary(),
        getSalesProfit("hoje"),
        getProfilePhoto(),
      ]);
      setSummary(s);
      new BatchRepository(db)
        .listOpen()
        .then((l) => {
          setOpenBatches(l);
          setStaleBatches(
            l.filter(
              (b) => Date.now() - new Date(b.startedAt).getTime() >= 86400000,
            ),
          );
        })
        .catch(() => {});
      setSalesProfit(salesData.salesProfit);
      setCostOfGoods(salesData.costOfGoods);
      setSoldCost(salesData.soldCost ?? 0);
      setBatchCost(salesData.batchCost ?? 0);
      setBusinessExpenses(salesData.businessExpenses ?? 0);
      setProfilePhoto(photo);
      setPhase1Loading(false);

      // Fase 2 — Resto das informações
      const [restock, rec, last, goal, sync, recent] = await Promise.all([
        inventoryRepo.getProductsNeedingRestock(),
        getTotalReceivable(),
        getLastInvoiceItems(),
        savingsRepo.getGoalProgress(),
        getSyncStatus(),
        getRecentTransactions(10),
      ]);
      setRestockAlerts(restock);
      setReceivable(rec);
      setLastSale(last);
      setSavingGoal(goal);
      setSyncStatus(sync);
      setRecentTransactions(recent);
      setPhase2Loading(false);
    } catch (err) {
      console.log("Erro ao carregar dados do dashboard:", err);
      setPhase1Loading(false);
      setPhase2Loading(false);
    }
  }

  async function onRefresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  function handleScroll(event: NativeSyntheticEvent<NativeScrollEvent>) {
    const currentY = event.nativeEvent.contentOffset.y;
    const delta = currentY - lastScrollY.current;

    if (Math.abs(delta) > 10) {
      setFooterVisible(delta < 0 || currentY < 50);
      lastScrollY.current = currentY;
    }
  }

  function handleRepeatSale() {
    if (!lastSale) return;
    router.push({
      pathname: "/(tabs)/faturas/novo",
      params: { repeatFrom: lastSale.invoiceId },
    });
  }

  const isProfitNegative = salesProfit < 0;
  const pendingAmountToday = Math.max(
    0,
    summary.totalSold - summary.cashReceived,
  );

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      {/* 1. Bar de Sincronização */}
      {syncStatus !== "no_account" && (
        <View style={styles.syncBar}>
          {syncStatus === "synced" ? (
            <CloudCheck size={16} color={theme.colors.onSurfaceVariant} />
          ) : (
            <CloudOff size={16} color={theme.colors.error} />
          )}
          <Text style={styles.syncText}>
            {syncStatus === "synced" ? "Sincronizado" : "Sem ligação"}
          </Text>
        </View>
      )}

      {/* Wrapper Principal de Conteúdo Centralizado em Tablets */}
      <View style={[styles.mainWrapper, { maxWidth: contentMaxWidth }]}>
        {/* 2. Header do Utilizador */}
        <View style={styles.header}>
          <View style={styles.userInfo}>
            <AvatarInitials
              name={businessName}
              photoUri={profilePhoto}
              size={42}
            />
            <Text
              style={[styles.headerTitle, isSmallScreen && { fontSize: 18 }]}
              numberOfLines={1}
            >
              {businessName}
            </Text>
          </View>
          <Pressable
            onPress={onRefresh}
            hitSlop={12}
            style={({ pressed }) => [
              styles.refreshBtn,
              pressed && styles.pressed,
            ]}
          >
            <RotateCcw size={20} color={theme.colors.primary} />
          </Pressable>
        </View>

        <ScrollView
          keyboardShouldPersistTaps="handled"
          style={styles.container}
          contentContainerStyle={[
            styles.content,
            { paddingBottom: insets.bottom + 100 },
          ]}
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
          {/* Resumo do dia em cartões, como os stories */}
          <Pressable
            onPress={() => setStoriesOpen(true)}
            style={({ pressed }) => [
              {
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
                marginBottom: 10,
                padding: 12,
                borderRadius: 16,
                backgroundColor: theme.colors.surfaceContainerLowest,
                borderWidth: 1,
                borderColor: theme.colors.outlineVariant,
              },
              pressed && { opacity: 0.85 },
            ]}
          >
            <View
              style={{
                width: 46,
                height: 46,
                borderRadius: 23,
                borderWidth: 3,
                borderColor: theme.colors.primary,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <HomeIcon size={20} color={theme.colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text
                style={{ fontWeight: "800", color: theme.colors.onSurface }}
              >
                O teu dia
              </Text>
              <Text
                style={{ fontSize: 12, color: theme.colors.onSurfaceVariant }}
              >
                Toca para ver o resumo de hoje
              </Text>
            </View>
            <ChevronRight size={18} color={theme.colors.outline} />
          </Pressable>

          {/* Levas abertas há dias: lembrete para não esquecer de fechar */}
          {staleBatches.slice(0, 2).map((b) => {
            const days = Math.floor(
              (Date.now() - new Date(b.startedAt).getTime()) / 86400000,
            );
            return (
              <Pressable
                key={b.id}
                onPress={() =>
                  router.push(`/(tabs)/estoque/produto/${b.productId}` as any)
                }
                style={{
                  marginHorizontal: 16,
                  marginBottom: 10,
                  padding: 14,
                  borderRadius: 16,
                  backgroundColor: theme.colors.primaryContainer,
                  borderWidth: 1,
                  borderColor: theme.colors.primary,
                }}
              >
                <Text
                  style={{ fontWeight: "800", color: theme.colors.onSurface }}
                >
                  A leva de {b.productName} já acabou?
                </Text>
                <Text
                  style={{
                    fontSize: 12,
                    color: theme.colors.onSurfaceVariant,
                    marginTop: 2,
                  }}
                >
                  Aberta há {days} {days === 1 ? "dia" : "dias"} · toca para
                  fechar e ver o lucro
                </Text>
              </Pressable>
            );
          })}

          {/* 3. Métricas Principais (Clicáveis para ver composição) */}
          <View style={styles.metricsContainer}>
            <View
              style={[styles.metricsRow, isSmallScreen && styles.metricsColumn]}
            >
              {phase1Loading ? (
                <>
                  <View style={styles.metricCard}>
                    <Skeleton width="70%" height={12} borderRadius={4} />
                    <Skeleton
                      width="90%"
                      height={28}
                      borderRadius={6}
                      style={{ marginTop: 10 }}
                    />
                  </View>
                  <View style={styles.metricCard}>
                    <Skeleton width="70%" height={12} borderRadius={4} />
                    <Skeleton
                      width="90%"
                      height={28}
                      borderRadius={6}
                      style={{ marginTop: 10 }}
                    />
                  </View>
                </>
              ) : (
                <>
                  {/* Card Recebido Hoje (Aprimorado e Clicável) */}
                  <Pressable
                    style={({ pressed }) => [
                      styles.metricCard,
                      pressed && styles.pressed,
                    ]}
                    onPress={() => setActiveModal("received")}
                  >
                    <View style={styles.metricHeader}>
                      <Text style={styles.metricLabel}>Recebido Hoje</Text>
                      <TrendingUp size={18} color={theme.colors.primary} />
                    </View>
                    <Text
                      style={[
                        styles.metricValue,
                        isSmallScreen && { fontSize: 18 },
                      ]}
                    >
                      {summary.cashReceived.toLocaleString("pt-AO")}
                      <Text style={styles.currencySymbol}> Kz</Text>
                    </Text>
                    <View style={styles.metricSubInfoRow}>
                      <Text style={styles.metricSubInfoText}>
                        Faturado: {summary.totalSold.toLocaleString("pt-AO")} Kz
                      </Text>
                    </View>
                    <Text style={styles.metricTapHint}>
                      Toque para ver detalhes
                    </Text>
                  </Pressable>

                  {/* Card Lucro das Vendas (Clicável) */}
                  <Pressable
                    style={({ pressed }) => [
                      styles.metricCard,
                      isProfitNegative && styles.metricCardNegative,
                      pressed && styles.pressed,
                    ]}
                    onPress={() => setActiveModal("profit")}
                  >
                    <View style={styles.metricHeader}>
                      <Text
                        style={[
                          styles.metricLabel,
                          isProfitNegative && styles.metricLabelNegative,
                        ]}
                      >
                        {isProfitNegative
                          ? "Prejuízo de Hoje"
                          : "Lucro das Vendas"}
                      </Text>
                      {isProfitNegative ? (
                        <TrendingDown size={18} color={theme.colors.error} />
                      ) : (
                        <Wallet size={18} color={theme.colors.secondary} />
                      )}
                    </View>
                    <Text
                      style={[
                        styles.metricValue,
                        isProfitNegative && { color: theme.colors.error },
                        isSmallScreen && { fontSize: 18 },
                      ]}
                    >
                      {salesProfit.toLocaleString("pt-AO")}
                      <Text style={styles.currencySymbol}> Kz</Text>
                    </Text>
                    <Text
                      style={[
                        styles.metricTapHint,
                        isProfitNegative && { color: theme.colors.error },
                      ]}
                    >
                      Toque para ver detalhes
                    </Text>
                  </Pressable>
                </>
              )}
            </View>

            {!phase1Loading &&
              salesProfit === summary.cashReceived &&
              summary.cashReceived > 0 && (
                <Text style={styles.metricHint}>
                  Ainda sem custo de produto registado nas vendas de hoje
                </Text>
              )}
          </View>

          {/* Levas abertas: custo ainda por recuperar com as vendas */}
          {openBatches.length > 0 && (
            <View
              style={{
                marginHorizontal: 16,
                marginBottom: 12,
                padding: 14,
                borderRadius: 16,
                backgroundColor: theme.colors.surfaceContainerLow ?? "#f7f7f8",
                gap: 10,
              }}
            >
              <Text
                style={{ fontWeight: "800", color: theme.colors.onSurface }}
              >
                Levas abertas
              </Text>
              {openBatches.map((b) => {
                const falta = b.totalCost - b.salesTotal;
                const recuperou = falta <= 0;
                const kz = (n: number) =>
                  `${Math.round(Math.abs(n)).toLocaleString("pt-AO")} Kz`;
                return (
                  <View key={b.id} style={{ gap: 2 }}>
                    <Text
                      style={{
                        fontWeight: "700",
                        color: theme.colors.onSurface,
                      }}
                    >
                      {b.productName}
                    </Text>
                    <Text
                      style={{
                        fontSize: 12,
                        color: theme.colors.onSurfaceVariant,
                      }}
                    >
                      Custo da leva: {kz(b.totalCost)} · Vendido até agora:{" "}
                      {kz(b.salesTotal)}
                    </Text>
                    <Text
                      style={{
                        fontSize: 13,
                        fontWeight: "600",
                        color: recuperou ? "#1b7f3b" : theme.colors.error,
                      }}
                    >
                      {recuperou
                        ? `Já recuperaste o custo. Lucro até agora: ${kz(-falta)}`
                        : `Ainda faltam ${kz(falta)} em vendas para cobrir o custo`}
                    </Text>
                  </View>
                );
              })}
              <Text
                style={{ fontSize: 11, color: theme.colors.onSurfaceVariant }}
              >
                O prejuízo do dia em que abres a leva diminui com as vendas dos
                dias seguintes. O resultado final fecha em "Acabou".
              </Text>
            </View>
          )}

          {/* 4. Card Opcional: Caderneta */}
          {phase2Loading ? (
            <Skeleton
              width="100%"
              height={64}
              borderRadius={theme.rounded.default}
              style={{ marginBottom: theme.spacing.stackLg }}
            />
          ) : (
            receivable > 0 && (
              <Pressable
                style={({ pressed }) => [
                  styles.receivableCard,
                  pressed && styles.pressed,
                ]}
                onPress={() => router.push("/(tabs)/mais/caderneta")}
              >
                <BookOpen color={theme.colors.tertiary} size={22} />
                <View style={styles.receivableInfo}>
                  <Text style={styles.receivableLabel}>
                    Tens a receber na Caderneta
                  </Text>
                  <Text style={styles.receivableValue}>
                    {receivable.toLocaleString("pt-AO")} Kz
                  </Text>
                </View>
                <ChevronRight size={18} color={theme.colors.outline} />
              </Pressable>
            )
          )}

          {/* 5. Meta de Poupança */}
          {savingGoal && (
            <View style={styles.goalCard}>
              <View style={styles.goalHeader}>
                <Text style={styles.goalTitle}>Meta de Poupança</Text>
                <Text style={styles.goalBadge}>{savingGoal.percentage}%</Text>
              </View>
              <Text style={styles.goalSubtitle}>{savingGoal.title}</Text>
              <View style={styles.progressBarTrack}>
                <View
                  style={[
                    styles.progressBarFill,
                    { width: `${Math.min(savingGoal.percentage, 100)}%` },
                  ]}
                />
              </View>
            </View>
          )}

          {/* 6. Repetir Última Venda */}
          {!phase2Loading && lastSale && lastSale.items.length > 0 && (
            <Pressable
              style={({ pressed }) => [
                styles.repeatBtn,
                pressed && styles.pressed,
              ]}
              onPress={handleRepeatSale}
            >
              <RotateCcw color={theme.colors.primary} size={18} />
              <Text style={styles.repeatBtnText}>Repetir Última Venda</Text>
            </Pressable>
          )}

          {/* 7. Alertas de Reposição de Stock */}
          {phase2Loading ? (
            <View style={styles.sectionContainer}>
              <Skeleton
                width={120}
                height={16}
                borderRadius={4}
                style={{ marginBottom: 10 }}
              />
              <Skeleton
                width="100%"
                height={56}
                borderRadius={theme.rounded.default}
                style={{ marginBottom: 8 }}
              />
              <Skeleton
                width="100%"
                height={56}
                borderRadius={theme.rounded.default}
              />
            </View>
          ) : (
            restockAlerts.length > 0 && (
              <View style={styles.sectionContainer}>
                <Text style={styles.sectionTitle}>Avisos de Stock</Text>
                {restockAlerts.map((item) => (
                  <View key={item.id} style={styles.alertItem}>
                    <Pressable
                      style={styles.alertItemInfo}
                      onPress={() =>
                        router.push(`/(tabs)/estoque/produto/${item.id}`)
                      }
                    >
                      <Text style={styles.alertItemName}>{item.name}</Text>
                      <Text style={styles.alertItemStock}>
                        {item.daysLeft < 1
                          ? "Acaba hoje ou amanhã"
                          : `Acaba em ~${Math.round(item.daysLeft)} dias`}
                      </Text>
                    </Pressable>
                    <Pressable
                      style={({ pressed }) => [
                        styles.callIconBtn,
                        pressed && styles.pressed,
                      ]}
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
              <Pressable
                onPress={() => router.push("/(tabs)/faturas")}
                style={({ pressed }) => [pressed && styles.pressed]}
              >
                <Text style={styles.seeAllText}>Ver tudo</Text>
              </Pressable>
            </View>

            {phase2Loading ? (
              <SkeletonList count={4} />
            ) : recentTransactions.length === 0 ? (
              <Text style={styles.emptyText}>
                Ainda sem movimentações registadas hoje
              </Text>
            ) : (
              recentTransactions.map((t) => {
                const isPositive = t.kind === "venda" || t.kind === "entrada";
                const Icon =
                  t.kind === "venda"
                    ? ShoppingBag
                    : t.kind === "gasto"
                      ? Truck
                      : t.kind === "retirada"
                        ? HomeIcon
                        : Gift;

                return (
                  <View key={t.id} style={styles.transactionCard}>
                    <View style={styles.iconCircle}>
                      <Icon
                        size={20}
                        color={
                          isPositive
                            ? theme.colors.primary
                            : theme.colors.tertiary
                        }
                      />
                    </View>
                    <View style={styles.transactionDetails}>
                      <Text style={styles.transactionTitle}>{t.label}</Text>
                      <Text style={styles.transactionTime}>
                        {t.createdAt.toLocaleDateString("pt-AO", {
                          day: "2-digit",
                          month: "short",
                        })}
                      </Text>
                    </View>
                    <Text
                      style={[
                        styles.transactionAmount,
                        {
                          color: isPositive
                            ? theme.colors.secondary
                            : theme.colors.error,
                        },
                        isSmallScreen && { fontSize: 14 },
                      ]}
                    >
                      {isPositive ? "+" : "-"}
                      {t.amount.toLocaleString("pt-AO")} Kz
                    </Text>
                  </View>
                );
              })
            )}
          </View>
        </ScrollView>
      </View>

      {/* 9. Botão de Ação Principal (FAB Flutuante) */}
      <Animated.View
        style={[
          styles.footerBar,
          {
            transform: [{ translateY: footerTranslateY }],
            bottom: insets.bottom + theme.spacing.stackMd,
            maxWidth: contentMaxWidth,
            alignSelf: "center",
          },
        ]}
      >
        <Pressable
          style={({ pressed }) => [styles.ctaButton, pressed && styles.pressed]}
          onPress={() => router.push("/(tabs)/faturas/novo")}
        >
          <PlusCircle color={theme.colors.onPrimary} size={20} />
          <Text style={styles.ctaButtonText}>Registar Venda</Text>
        </Pressable>
      </Animated.View>

      {/* Modal Detalhado Aprimorado: Recebido Hoje */}
      <Modal
        visible={activeModal === "received"}
        transparent
        animationType="fade"
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Detalhes: Recebido Hoje</Text>
              <Pressable onPress={() => setActiveModal(null)} hitSlop={12}>
                <X size={20} color={theme.colors.onSurfaceVariant} />
              </Pressable>
            </View>

            <Text style={styles.modalSubtitle}>
              Acompanha o dinheiro que efetivamente entrou na caixa comparado
              com o valor total negociado hoje.
            </Text>

            <View style={styles.modalRow}>
              <Text style={styles.modalRowLabel}>
                Total das Vendas (Bruto):
              </Text>
              <Text style={styles.modalRowValue}>
                {summary.totalSold.toLocaleString("pt-AO")} Kz
              </Text>
            </View>

            <View style={styles.modalRow}>
              <Text style={styles.modalRowLabel}>
                Dinheiro Líquido Recebido:
              </Text>
              <Text
                style={[
                  styles.modalRowValue,
                  { color: theme.colors.primary, fontWeight: "700" },
                ]}
              >
                {summary.cashReceived.toLocaleString("pt-AO")} Kz
              </Text>
            </View>

            {pendingAmountToday > 0 && (
              <View style={styles.modalRow}>
                <Text style={styles.modalRowLabel}>
                  Valor Fiado / Caderneta (Hoje):
                </Text>
                <Text
                  style={[
                    styles.modalRowValue,
                    { color: theme.colors.tertiary },
                  ]}
                >
                  {pendingAmountToday.toLocaleString("pt-AO")} Kz
                </Text>
              </View>
            )}

            <View style={styles.modalDivider} />

            <View style={styles.modalInfoBox}>
              <ShoppingBag size={16} color={theme.colors.primary} />
              <Text style={styles.modalInfoText}>
                Total de {summary.invoiceCount}{" "}
                {summary.invoiceCount === 1
                  ? "fatura gerada"
                  : "faturas geradas"}{" "}
                nas operações de hoje.
              </Text>
            </View>

            <Pressable
              style={styles.modalCloseBtn}
              onPress={() => setActiveModal(null)}
            >
              <Text style={styles.modalCloseBtnText}>Fechar</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Modal Detalhado: Lucro / Prejuízo das Vendas */}
      <Modal
        visible={activeModal === "profit"}
        transparent
        animationType="fade"
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {isProfitNegative
                  ? "Análise de Prejuízo do Dia"
                  : "Composição do Lucro Real"}
              </Text>
              <Pressable onPress={() => setActiveModal(null)} hitSlop={12}>
                <X size={20} color={theme.colors.onSurfaceVariant} />
              </Pressable>
            </View>

            <Text style={styles.modalSubtitle}>
              {isProfitNegative
                ? "Os custos e gastos do negócio superaram o total faturado nas vendas hoje."
                : "Cálculo limpo obtido através das vendas de hoje após abater todos os custos e despesas:"}
            </Text>

            <View style={styles.modalRow}>
              <Text style={styles.modalRowLabel}>(+) Total Recebido:</Text>
              <Text style={styles.modalRowValue}>
                +{summary.cashReceived.toLocaleString("pt-AO")} Kz
              </Text>
            </View>

            <View style={styles.modalRow}>
              <Text style={styles.modalRowLabel}>(-) Custo dos Produtos:</Text>
              <Text
                style={[styles.modalRowValue, { color: theme.colors.error }]}
              >
                -{costOfGoods.toLocaleString("pt-AO")} Kz
              </Text>
            </View>
            {batchCost > 0 && (
              <>
                <View style={styles.modalRow}>
                  <Text
                    style={[
                      styles.modalRowLabel,
                      { fontSize: 12, paddingLeft: 12 },
                    ]}
                  >
                    · das unidades vendidas:
                  </Text>
                  <Text style={[styles.modalRowValue, { fontSize: 12 }]}>
                    {Math.round(soldCost).toLocaleString("pt-AO")} Kz
                  </Text>
                </View>
                <View style={styles.modalRow}>
                  <Text
                    style={[
                      styles.modalRowLabel,
                      { fontSize: 12, paddingLeft: 12 },
                    ]}
                  >
                    · das levas começadas hoje:
                  </Text>
                  <Text style={[styles.modalRowValue, { fontSize: 12 }]}>
                    {Math.round(batchCost).toLocaleString("pt-AO")} Kz
                  </Text>
                </View>
              </>
            )}

            <View style={styles.modalRow}>
              <Text style={styles.modalRowLabel}>(-) Gastos do Negócio:</Text>
              <Text
                style={[styles.modalRowValue, { color: theme.colors.error }]}
              >
                -{businessExpenses.toLocaleString("pt-AO")} Kz
              </Text>
            </View>

            <View style={styles.modalDivider} />

            {/* Resultado Final com Diferenciação Positiva / Negativa */}
            <View style={styles.modalResultContainer}>
              <View style={styles.modalRow}>
                <Text
                  style={[
                    styles.modalRowLabel,
                    { fontWeight: "700", color: theme.colors.onBackground },
                  ]}
                >
                  ={" "}
                  {isProfitNegative
                    ? "Prejuízo Líquido:"
                    : "Lucro Líquido Real:"}
                </Text>
                <Text
                  style={[
                    styles.modalRowValue,
                    {
                      fontWeight: "800",
                      fontSize: 16,
                      color: isProfitNegative
                        ? theme.colors.error
                        : theme.colors.secondary,
                    },
                  ]}
                >
                  {salesProfit.toLocaleString("pt-AO")} Kz
                </Text>
              </View>
            </View>

            {isProfitNegative && (
              <View style={styles.warningAlertBox}>
                <AlertCircle size={16} color={theme.colors.error} />
                <Text style={styles.warningAlertText}>
                  Atenção: Os gastos operacionais ou o custo das mercadorias
                  estão acima do volume de vendas.
                </Text>
              </View>
            )}

            <Pressable
              style={[
                styles.modalCloseBtn,
                isProfitNegative && { backgroundColor: theme.colors.error },
              ]}
              onPress={() => setActiveModal(null)}
            >
              <Text style={styles.modalCloseBtnText}>Fechar</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      <DayStories
        visible={storiesOpen}
        onClose={() => setStoriesOpen(false)}
        data={{
          businessName,
          invoiceCount: summary.invoiceCount,
          totalSold: summary.totalSold,
          cashReceived: summary.cashReceived,
          profit: salesProfit,
          receivable,
          lowStock: restockAlerts.map((r: any) => r.name).filter(Boolean),
        }}
      />

      {/* Modal de Chamada de Fornecedor */}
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
    alignItems: "center",
  },
  mainWrapper: {
    flex: 1,
    width: "100%",
  },
  syncBar: {
    width: "100%",
    height: 32,
    backgroundColor: theme.colors.surfaceContainerLow,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: theme.spacing.stackSm,
  },
  syncText: {
    ...theme.typography.labelBold,
    color: theme.colors.onSurfaceVariant,
    fontSize: 12,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: theme.spacing.marginMobile,
    paddingVertical: theme.spacing.stackMd,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.outlineVariant,
  },
  userInfo: {
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing.stackSm,
    flex: 1,
  },
  headerTitle: {
    ...theme.typography.headlineMd,
    color: theme.colors.primary,
    flex: 1,
    fontWeight: "900",
  },
  refreshBtn: {
    padding: theme.spacing.stackSm,
    borderRadius: theme.rounded.full,
    backgroundColor: theme.colors.surfaceContainerLow,
  },
  container: {
    flex: 1,
  },
  content: {
    paddingHorizontal: theme.spacing.marginMobile,
    paddingTop: theme.spacing.stackLg,
  },
  metricsContainer: {
    width: "100%",
    marginBottom: theme.spacing.stackLg,
  },
  metricsRow: {
    flexDirection: "row",
    gap: theme.spacing.gutter,
    width: "100%",
  },
  metricsColumn: {
    flexDirection: "column",
  },
  metricCard: {
    flex: 1,
    backgroundColor: theme.colors.surfaceContainerLowest,
    borderRadius: theme.rounded.default,
    padding: theme.spacing.stackMd,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
    elevation: 1,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
  },
  metricCardNegative: {
    borderColor: theme.colors.error,
    backgroundColor: "rgba(211, 47, 47, 0.03)",
  },
  metricHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: theme.spacing.stackSm,
  },
  metricLabel: {
    ...theme.typography.bodyMd,
    fontSize: 13,
    color: theme.colors.onSurfaceVariant,
  },
  metricLabelNegative: {
    color: theme.colors.error,
    fontWeight: "700",
  },
  metricValue: {
    ...theme.typography.headlineMd,
    color: theme.colors.onSurface,
    fontWeight: "700",
  },
  currencySymbol: {
    fontSize: 12,
    fontWeight: "400",
  },
  metricSubInfoRow: {
    marginTop: 4,
  },
  metricSubInfoText: {
    fontSize: 11,
    color: theme.colors.onSurfaceVariant,
    fontWeight: "500",
  },
  metricTapHint: {
    fontSize: 10,
    color: theme.colors.primary,
    marginTop: 6,
    fontWeight: "600",
  },
  metricHint: {
    ...theme.typography.bodyMd,
    fontSize: 12,
    color: theme.colors.outline,
    marginTop: theme.spacing.stackSm,
    textAlign: "center",
  },
  receivableCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: theme.colors.surfaceContainerLowest,
    padding: theme.spacing.stackMd,
    borderRadius: theme.rounded.default,
    marginBottom: theme.spacing.stackLg,
    gap: theme.spacing.stackMd,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
    elevation: 1,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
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
    fontSize: 16,
    fontWeight: "700",
  },
  goalCard: {
    backgroundColor: theme.colors.surfaceContainerLowest,
    padding: theme.spacing.stackMd,
    borderRadius: theme.rounded.default,
    marginBottom: theme.spacing.stackLg,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
  },
  goalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 4,
  },
  goalTitle: {
    ...theme.typography.labelBold,
    color: theme.colors.onBackground,
  },
  goalBadge: {
    ...theme.typography.labelBold,
    color: theme.colors.primary,
    fontSize: 12,
  },
  goalSubtitle: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
    marginBottom: theme.spacing.stackSm,
    fontSize: 13,
  },
  progressBarTrack: {
    height: 8,
    backgroundColor: theme.colors.surfaceContainerHigh,
    borderRadius: theme.rounded.full,
    overflow: "hidden",
  },
  progressBarFill: {
    height: "100%",
    backgroundColor: theme.colors.primary,
  },
  repeatBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: theme.colors.surfaceContainerLow,
    paddingVertical: 12,
    paddingHorizontal: theme.spacing.stackMd,
    borderRadius: theme.rounded.default,
    marginBottom: theme.spacing.stackLg,
    gap: theme.spacing.stackSm,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
  },
  repeatBtnText: {
    ...theme.typography.labelBold,
    color: theme.colors.primary,
  },
  sectionContainer: {
    marginBottom: theme.spacing.stackLg,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: theme.spacing.stackMd,
  },
  sectionTitle: {
    ...theme.typography.headlineMd,
    color: theme.colors.onBackground,
    fontSize: 18,
  },
  seeAllText: {
    ...theme.typography.labelBold,
    color: theme.colors.primary,
  },
  emptyText: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
    textAlign: "center",
    marginVertical: theme.spacing.stackMd,
  },
  transactionCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: theme.colors.surfaceContainerLowest,
    padding: theme.spacing.stackMd,
    borderRadius: theme.rounded.default,
    marginBottom: theme.spacing.stackSm,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
  },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: theme.rounded.full,
    backgroundColor: theme.colors.surfaceContainerLow,
    justifyContent: "center",
    alignItems: "center",
    marginRight: theme.spacing.stackMd,
  },
  transactionDetails: {
    flex: 1,
  },
  transactionTitle: {
    ...theme.typography.labelBold,
    fontSize: 15,
    color: theme.colors.onBackground,
  },
  transactionTime: {
    ...theme.typography.bodyMd,
    fontSize: 12,
    color: theme.colors.onSurfaceVariant,
  },
  transactionAmount: {
    ...theme.typography.headlineMd,
    fontSize: 15,
    fontWeight: "700",
  },
  alertItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: theme.colors.surfaceContainerLowest,
    padding: theme.spacing.stackMd,
    borderRadius: theme.rounded.default,
    marginBottom: theme.spacing.stackSm,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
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
    fontSize: 12,
    fontWeight: "600",
  },
  callIconBtn: {
    padding: theme.spacing.stackSm,
    borderRadius: theme.rounded.full,
    backgroundColor: theme.colors.surfaceContainerLow,
  },
  footerBar: {
    position: "absolute",
    left: theme.spacing.marginMobile,
    right: theme.spacing.marginMobile,
  },
  ctaButton: {
    height: 52,
    backgroundColor: theme.colors.primary,
    borderRadius: theme.rounded.full,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: theme.spacing.stackSm,
    elevation: 6,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
  },
  ctaButtonText: {
    ...theme.typography.mobileAction,
    color: theme.colors.onPrimary,
    fontSize: 15,
  },
  pressed: {
    opacity: 0.75,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  modalContent: {
    width: "100%",
    maxWidth: 400,
    backgroundColor: theme.colors.surfaceContainerLowest,
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: theme.colors.onBackground,
  },
  modalSubtitle: {
    fontSize: 13,
    color: theme.colors.onSurfaceVariant,
    marginBottom: 16,
    lineHeight: 18,
  },
  modalRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 8,
  },
  modalRowLabel: {
    fontSize: 14,
    color: theme.colors.onSurfaceVariant,
  },
  modalRowValue: {
    fontSize: 14,
    fontWeight: "600",
    color: theme.colors.onBackground,
  },
  modalDivider: {
    height: 1,
    backgroundColor: theme.colors.outlineVariant,
    marginVertical: 12,
  },
  modalInfoBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: theme.colors.surfaceContainerLow,
    padding: 10,
    borderRadius: 10,
    gap: 8,
    marginBottom: 16,
  },
  modalInfoText: {
    fontSize: 12,
    color: theme.colors.onSurfaceVariant,
    flex: 1,
    fontWeight: "500",
  },
  modalResultContainer: {
    backgroundColor: theme.colors.surfaceContainerLow,
    borderRadius: 12,
    paddingHorizontal: 4,
    marginBottom: 12,
  },
  warningAlertBox: {
    flexDirection: "row",
    backgroundColor: "rgba(211, 47, 47, 0.08)",
    padding: 10,
    borderRadius: 10,
    gap: 8,
    alignItems: "center",
    marginBottom: 16,
    borderWidth: 1,
    borderColor: "rgba(211, 47, 47, 0.2)",
  },
  warningAlertText: {
    fontSize: 12,
    color: theme.colors.error,
    flex: 1,
    fontWeight: "500",
  },
  modalCloseBtn: {
    backgroundColor: theme.colors.primary,
    height: 44,
    borderRadius: 22,
    justifyContent: "center",
    alignItems: "center",
    marginTop: 4,
  },
  modalCloseBtnText: {
    color: theme.colors.onPrimary,
    fontWeight: "700",
    fontSize: 14,
  },
});
