import { CenteredModal } from "@/src/components/CenteredModal";
import { SkeletonList } from "@/src/components/SkeletonList";
import { theme } from "@/src/constants/theme";
import { db } from "@/src/db/client";
import { useResetOnTabBlur } from "@/src/hooks/useResetOnTabBlur";
import {
  InvoiceListFilter,
  InvoiceRepository,
} from "@/src/repositories/invoice.repository";
import { usePullRefresh } from "@/src/hooks/usePullRefresh";
import { router, useFocusEffect } from "expo-router";
import {
  Check,
  ChevronRight,
  FileText,
  Filter,
  Plus,
  Search,
  X,
} from "lucide-react-native";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const invoiceRepo = new InvoiceRepository(db);

type InvoiceRow = {
  id: string;
  number: number;
  total: number;
  createdAt: Date;
  status: string;
  paymentStatus: string;
  customerName: string | null;
};

type ProductSearch = Awaited<ReturnType<InvoiceRepository["searchByProduct"]>>;

const FILTER_LABELS: Record<InvoiceListFilter, string> = {
  todas: "Todas",
  pago: "Pagas",
  caderneta: "Em caderneta",
  parcial: "Parciais",
  anulada: "Anuladas",
};

const PAYMENT_STATUS_CONFIG: Record<
  string,
  { label: string; bg: string; color: string }
> = {
  pago: { label: "Pago", bg: "#E6F4EA", color: "#137333" },
  caderneta: { label: "Caderneta", bg: "#FEF7E0", color: "#B06000" },
  parcial: { label: "Parcial", bg: "#E8F0FE", color: "#1A73E8" },
  anulada: { label: "Anulada", bg: "#FCE8E6", color: "#C5221F" },
};

const PAGE_SIZE = 15;
const MIN_SEARCH = 2;

const fmtDate = (d: Date) =>
  new Date(d).toLocaleDateString("pt-AO", { day: "2-digit", month: "short" });

export default function FaturasList() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();

  const isSmallScreen = width < 360;
  const isTablet = width >= 768;
  const contentMaxWidth = isTablet ? 720 : "100%";

  const [invoices, setInvoices] = useState<InvoiceRow[]>([]);
  const [filter, setFilter] = useState<InvoiceListFilter>("todas");
  const [showFilterMenu, setShowFilterMenu] = useState(false);
  const [loading, setLoading] = useState(true);
  const [hasAny, setHasAny] = useState(true);
  const [hasMore, setHasMore] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);

  const [search, setSearch] = useState("");
  const [searching, setSearching] = useState(false);
  const [productResult, setProductResult] = useState<ProductSearch | null>(
    null,
  );

  const requestId = useRef(0);
  const offsetRef = useRef(0);

  // A pesquisa/filtro não sobrevivem a uma saída desta tab.
  useResetOnTabBlur(() => {
    setSearch("");
    setFilter("todas");
  });

  const loadFirstPage = useCallback(async (f: InvoiceListFilter) => {
    const id = ++requestId.current;
    setLoading(true);
    try {
      const data = await invoiceRepo.findPage(f, PAGE_SIZE, 0);
      if (id !== requestId.current) return;
      setInvoices(data);
      offsetRef.current = data.length;
      setHasMore(data.length === PAGE_SIZE);
      if (f === "todas") setHasAny(data.length > 0);
    } catch (error) {
      console.error("Erro ao carregar faturas:", error);
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadFirstPage(filter);
    }, [filter, loadFirstPage]),
  );

  const { refreshing, onRefresh } = usePullRefresh(() => loadFirstPage(filter));

  async function loadMore() {
    if (!hasMore || isLoadingMore || loading) return;
    setIsLoadingMore(true);
    const id = requestId.current;
    try {
      const data = await invoiceRepo.findPage(
        filter,
        PAGE_SIZE,
        offsetRef.current,
      );
      if (id !== requestId.current) return;
      offsetRef.current += data.length;
      setHasMore(data.length === PAGE_SIZE);
      setInvoices((prev) => [...prev, ...data]);
    } catch (error) {
      console.error("Erro ao carregar mais faturas:", error);
    } finally {
      setIsLoadingMore(false);
    }
  }

  // Pesquisa por produto (com pequena espera enquanto escreve)
  const term = search.trim();
  const isSearching = term.length >= MIN_SEARCH;
  useEffect(() => {
    if (!isSearching) {
      setProductResult(null);
      setSearching(false);
      return;
    }
    setSearching(true);
    const handle = setTimeout(() => {
      invoiceRepo
        .searchByProduct(term)
        .then(setProductResult)
        .finally(() => setSearching(false));
    }, 300);
    return () => clearTimeout(handle);
  }, [term, isSearching]);

  if (loading && invoices.length === 0 && !isSearching) {
    return (
      <View style={[styles.containerHead, { paddingTop: insets.top }]}>
        <View style={[styles.wrapper, { maxWidth: contentMaxWidth }]}>
          <View style={styles.headerRow}>
            <Text style={styles.textTitle}>Histórico de Faturas</Text>
          </View>
          <SkeletonList count={6} />
        </View>
      </View>
    );
  }

  if (!hasAny && filter === "todas") {
    return (
      <View style={[styles.empty, { paddingTop: insets.top }]}>
        <View style={styles.iconCircle}>
          <FileText color={theme.colors.outline} size={36} />
        </View>
        <Text style={styles.emptyTitle}>Sem faturas registadas</Text>
        <Text style={styles.emptyText}>
          Ainda não emitiste nenhuma fatura no sistema.
        </Text>
        <Pressable
          style={({ pressed }) => [styles.emptyCta, pressed && styles.pressed]}
          onPress={() => router.push("/(tabs)/faturas/novo")}
        >
          <Plus color={theme.colors.onPrimary} size={20} />
          <Text style={styles.emptyCtaText}>Emitir Primeira Fatura</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={[styles.containerHead, { paddingTop: insets.top }]}>
      <View style={[styles.wrapper, { maxWidth: contentMaxWidth }]}>
        <View style={styles.headerRow}>
          <Text style={[styles.textTitle, isSmallScreen && { fontSize: 18 }]}>
            Histórico de Faturas
          </Text>
          {!isSearching && (
            <Pressable
              style={({ pressed }) => [
                styles.filterBtn,
                pressed && styles.pressed,
              ]}
              onPress={() => setShowFilterMenu(true)}
            >
              <Filter size={16} color={theme.colors.onBackground} />
              <Text style={styles.filterBtnText}>{FILTER_LABELS[filter]}</Text>
            </Pressable>
          )}
        </View>

        {/* Pesquisar um produto nas faturas */}
        <View style={styles.searchBox}>
          <Search color={theme.colors.outline} size={18} />
          <TextInput
            style={styles.searchInput}
            placeholder="Em que faturas vendi... (produto)"
            placeholderTextColor={theme.colors.placeholder}
            value={search}
            onChangeText={setSearch}
            returnKeyType="search"
          />
          {search.length > 0 && (
            <Pressable onPress={() => setSearch("")} hitSlop={8}>
              <X size={18} color={theme.colors.outline} />
            </Pressable>
          )}
        </View>

        {isSearching ? (
          <FlatList
            keyboardShouldPersistTaps="handled"
            style={styles.container}
            contentContainerStyle={[
              styles.content,
              { paddingBottom: insets.bottom + 100 },
            ]}
            data={productResult?.rows ?? []}
            keyExtractor={(item, i) => `${item.invoiceId}:${i}`}
            ListHeaderComponent={
              productResult ? (
                <View style={styles.summaryBox}>
                  <Text style={styles.summaryTitle}>
                    Total vendido de "{term}"
                  </Text>
                  <Text style={styles.summaryValue}>
                    {productResult.totalRevenue.toLocaleString("pt-AO")} Kz
                  </Text>
                  <Text style={styles.summaryMeta}>
                    {productResult.totalQuantity.toLocaleString("pt-AO")} un. ·{" "}
                    {productResult.invoiceCount}{" "}
                    {productResult.invoiceCount === 1 ? "fatura" : "faturas"}{" "}
                    (anuladas não contam)
                  </Text>
                </View>
              ) : null
            }
            ListEmptyComponent={
              searching ? (
                <ActivityIndicator
                  style={{ marginTop: 32 }}
                  color={theme.colors.primary}
                />
              ) : (
                <Text style={styles.noResults}>
                  Nenhuma fatura tem produtos com "{term}".
                </Text>
              )
            }
            renderItem={({ item }) => {
              const cancelled = item.status === "anulada";
              return (
                <Pressable
                  style={({ pressed }) => [
                    styles.row,
                    pressed && styles.rowPressed,
                    cancelled && { opacity: 0.55 },
                  ]}
                  onPress={() =>
                    router.push(`/(tabs)/faturas/${item.invoiceId}`)
                  }
                >
                  <View style={styles.rowLeft}>
                    <Text style={styles.rowNumber}>
                      Fatura #{item.number}
                      {cancelled ? " · anulada" : ""}
                    </Text>
                    <Text style={styles.rowDate} numberOfLines={1}>
                      {item.productName} · {item.quantity} ×{" "}
                      {item.unitPrice.toLocaleString("pt-AO")} Kz
                    </Text>
                    <Text style={styles.rowDate} numberOfLines={1}>
                      {item.customerName ?? "Venda avulsa"} ·{" "}
                      {fmtDate(item.createdAt)}
                    </Text>
                  </View>
                  <View style={styles.rowRight}>
                    <Text style={styles.rowTotal}>
                      {item.subtotal.toLocaleString("pt-AO")} Kz
                    </Text>
                    <ChevronRight size={18} color={theme.colors.outline} />
                  </View>
                </Pressable>
              );
            }}
          />
        ) : (
          <FlatList
            keyboardShouldPersistTaps="handled"
            style={styles.container}
            contentContainerStyle={[
              styles.content,
              { paddingBottom: insets.bottom + 100 },
            ]}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[theme.colors.primary]} />}
            data={invoices}
            onEndReached={loadMore}
            onEndReachedThreshold={0.5}
            keyExtractor={(item) => item.id}
            removeClippedSubviews
            maxToRenderPerBatch={10}
            windowSize={5}
            initialNumToRender={8}
            ListEmptyComponent={
              loading ? null : (
                <Text style={styles.noResults}>
                  Nenhuma fatura neste filtro.
                </Text>
              )
            }
            ListFooterComponent={
              isLoadingMore ? (
                <ActivityIndicator
                  style={{ marginVertical: theme.spacing.stackLg }}
                  color={theme.colors.primary}
                />
              ) : (
                <View style={{ height: theme.spacing.stackLg }} />
              )
            }
            renderItem={({ item }) => {
              const key =
                item.status === "anulada" ? "anulada" : item.paymentStatus;
              const statusConfig =
                PAYMENT_STATUS_CONFIG[key] ?? PAYMENT_STATUS_CONFIG.pago;

              return (
                <Pressable
                  style={({ pressed }) => [
                    styles.row,
                    pressed && styles.rowPressed,
                  ]}
                  onPress={() => router.push(`/(tabs)/faturas/${item.id}`)}
                >
                  <View style={styles.rowLeft}>
                    <View style={styles.titleWithBadge}>
                      <Text style={styles.rowNumber}>
                        Fatura #{item.number}
                      </Text>
                      <View
                        style={[
                          styles.badge,
                          { backgroundColor: statusConfig.bg },
                        ]}
                      >
                        <Text
                          style={[
                            styles.badgeText,
                            { color: statusConfig.color },
                          ]}
                        >
                          {statusConfig.label}
                        </Text>
                      </View>
                    </View>

                    <Text style={styles.rowDate} numberOfLines={1}>
                      {item.customerName ?? "Venda avulsa"} ·{" "}
                      {fmtDate(item.createdAt)}
                    </Text>
                  </View>

                  <View style={styles.rowRight}>
                    <Text
                      style={[
                        styles.rowTotal,
                        isSmallScreen && { fontSize: 14 },
                      ]}
                    >
                      {item.total.toLocaleString("pt-AO")} Kz
                    </Text>
                    <ChevronRight size={18} color={theme.colors.outline} />
                  </View>
                </Pressable>
              );
            }}
          />
        )}
      </View>

      {/* Botão Flutuante (FAB) */}
      <Pressable
        style={({ pressed }) => [
          styles.fab,
          { bottom: insets.bottom + theme.spacing.stackLg },
          isTablet && { right: (width - 720) / 2 + theme.spacing.marginMobile },
          pressed && styles.pressed,
        ]}
        onPress={() => router.push("/(tabs)/faturas/novo")}
      >
        <Plus color={theme.colors.onPrimary} size={20} />
        {!isSmallScreen && (
          <Text style={styles.ctaButtonText}>Registar Venda</Text>
        )}
      </Pressable>

      <CenteredModal
        visible={showFilterMenu}
        onClose={() => setShowFilterMenu(false)}
        maxWidth={380}
      >
        <Text style={styles.filterMenuTitle}>Filtrar por</Text>
        {(Object.keys(FILTER_LABELS) as InvoiceListFilter[]).map((option) => (
          <Pressable
            key={option}
            style={({ pressed }) => [
              styles.filterOption,
              pressed && styles.pressed,
            ]}
            onPress={() => {
              setFilter(option);
              setShowFilterMenu(false);
            }}
          >
            <Text style={styles.filterOptionText}>{FILTER_LABELS[option]}</Text>
            {filter === option && (
              <Check size={18} color={theme.colors.primary} />
            )}
          </Pressable>
        ))}
      </CenteredModal>
    </View>
  );
}

const styles = StyleSheet.create({
  containerHead: {
    flex: 1,
    backgroundColor: theme.colors.background,
    alignItems: "center",
  },
  wrapper: {
    flex: 1,
    width: "100%",
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: theme.spacing.marginMobile,
    paddingVertical: theme.spacing.stackMd,
  },
  textTitle: {
    ...theme.typography.headlineMd,
    color: theme.colors.onBackground,
    fontWeight: "900",
  },
  filterBtn: {
    flexDirection: "row",
    gap: 6,
    alignItems: "center",
    backgroundColor: theme.colors.surfaceContainerLow,
    borderRadius: theme.rounded.full,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
  },
  filterBtnText: {
    color: theme.colors.onBackground,
    ...theme.typography.labelBold,
  },
  container: {
    flex: 1,
  },
  content: {
    paddingHorizontal: theme.spacing.marginMobile,
  },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: theme.colors.surfaceContainerLowest,
    padding: theme.spacing.stackMd,
    borderRadius: theme.rounded.default,
    marginBottom: theme.spacing.stackSm,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
    // Sombra subtil
    elevation: 1,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
  },
  rowPressed: {
    opacity: 0.7,
    backgroundColor: theme.colors.surfaceContainerLow,
  },
  rowLeft: {
    gap: 4,
    flex: 1,
    marginRight: 8,
  },
  titleWithBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flexWrap: "wrap",
  },
  rowNumber: {
    ...theme.typography.labelBold,
    color: theme.colors.onBackground,
    fontSize: 15,
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: theme.rounded.full,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: "700",
  },
  rowDate: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
    fontSize: 13,
  },
  rowRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  rowTotal: {
    ...theme.typography.headlineMd,
    color: theme.colors.primary,
    fontSize: 15,
    fontWeight: "700",
  },
  empty: {
    flex: 1,
    backgroundColor: theme.colors.background,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: theme.spacing.marginMobile,
  },
  iconCircle: {
    width: 64,
    height: 64,
    borderRadius: theme.rounded.full,
    backgroundColor: theme.colors.surfaceContainerLow,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: theme.spacing.stackSm,
  },
  emptyTitle: {
    ...theme.typography.headlineMd,
    color: theme.colors.onBackground,
    marginBottom: theme.spacing.stackSm,
  },
  emptyText: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
    textAlign: "center",
    marginBottom: theme.spacing.stackLg,
  },
  emptyCta: {
    height: 52,
    backgroundColor: theme.colors.primary,
    borderRadius: theme.rounded.full,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: theme.spacing.stackLg,
    gap: theme.spacing.stackSm,
  },
  emptyCtaText: {
    ...theme.typography.mobileAction,
    color: theme.colors.onPrimary,
  },
  fab: {
    position: "absolute",
    right: theme.spacing.marginMobile,
    height: 52,
    borderRadius: theme.rounded.full,
    backgroundColor: theme.colors.primary,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    elevation: 6,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
    paddingHorizontal: 20,
    gap: 8,
  },
  ctaButtonText: {
    ...theme.typography.mobileAction,
    color: theme.colors.onPrimary,
    fontSize: 15,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    alignItems: "center",
    justifyContent: "center",
  },
  filterMenuBox: {
    backgroundColor: theme.colors.surfaceContainerLowest,
    borderRadius: theme.rounded.lg,
    padding: theme.spacing.stackSm,
    elevation: 10,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.15,
    shadowRadius: 10,
  },
  filterMenuTitle: {
    color: theme.colors.onSurfaceVariant,
    fontSize: 12,
    fontWeight: "600",
    textTransform: "uppercase",
    padding: theme.spacing.stackMd,
  },
  filterOption: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 14,
    paddingHorizontal: theme.spacing.stackMd,
    borderRadius: theme.rounded.default,
  },
  filterOptionText: {
    color: theme.colors.onSurface,
    ...theme.typography.bodyMd,
  },
  pressed: {
    opacity: 0.75,
  },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginHorizontal: theme.spacing.marginMobile,
    marginBottom: theme.spacing.stackSm,
    paddingHorizontal: 12,
    height: 44,
    borderRadius: 14,
    backgroundColor: theme.colors.surfaceContainerLow,
  },
  searchInput: { flex: 1, fontSize: 14, color: theme.colors.onSurface },
  summaryBox: {
    backgroundColor: theme.colors.surfaceContainerLow,
    borderRadius: 16,
    padding: 16,
    marginBottom: theme.spacing.stackMd,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
  },
  summaryTitle: {
    fontSize: 12,
    fontWeight: "600",
    color: theme.colors.onSurfaceVariant,
  },
  summaryValue: {
    fontSize: 22,
    fontWeight: "800",
    color: theme.colors.primary,
    marginTop: 2,
  },
  summaryMeta: {
    fontSize: 12,
    color: theme.colors.onSurfaceVariant,
    marginTop: 4,
  },
  noResults: {
    textAlign: "center",
    color: theme.colors.onSurfaceVariant,
    marginTop: 32,
    fontSize: 14,
  },
});
