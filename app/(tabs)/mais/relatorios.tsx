import { ReportExtras } from "@/src/components/ReportExtras";
import {
  CATEGORY_COLORS,
  getCategoryIcon,
  getCategoryLabel,
} from "@/src/constants/expense-categories";
import { theme } from "@/src/constants/theme";
import { usePullRefresh } from "@/src/hooks/usePullRefresh";
import { openWhatsApp } from "@/src/utils/whatsapp";
import {
  getExpensesByCategory,
  getGrowthPercentage,
  getTopProducts,
  getWorkingCapital,
  type PeriodType,
} from "@/src/repositories/reports.repository";
import * as Print from "expo-print";
import { router, useFocusEffect } from "expo-router";
import * as Sharing from "expo-sharing";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Download,
  MessageCircle,
  ShoppingBag,
  TrendingUp,
} from "lucide-react-native";
import { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Svg, { Rect } from "react-native-svg";

type Summary = {
  totalExtra: number;
  totalInventoryPurchases: number;
  totalRetiradas: number;
  workingCapital: number;
  totalOperational: number;
  netProfit: number;
  cashReceived: number;
  costOfGoods: number;
  salesProfit: number;
};

type TopProduct = {
  productId: string;
  name: string;
  totalQuantity: number;
  totalRevenue: number;
};
type CategoryExpense = { category: string; total: number };

const PERIODS: { value: PeriodType; label: string }[] = [
  { value: "hoje", label: "Hoje" },
  { value: "semana", label: "Esta Semana" },
  { value: "mes", label: "Este Mês" },
];

const EMPTY_SUMMARY: Summary = {
  cashReceived: 0,
  costOfGoods: 0,
  salesProfit: 0,
  totalOperational: 0,
  totalInventoryPurchases: 0,
  totalExtra: 0,
  netProfit: 0,
  totalRetiradas: 0,
  workingCapital: 0,
};

// Componente do Gráfico de Distribuição por Segmentos
function DistributionBarChart({
  items,
}: {
  items: { total: number; color: string }[];
}) {
  const totalSum = useMemo(
    () => items.reduce((acc, curr) => acc + curr.total, 0),
    [items],
  );

  if (totalSum === 0) return null;

  let accumulatedPercent = 0;

  return (
    <View style={styles.chartContainer}>
      <Svg height="12" width="100%">
        {items.map((item, index) => {
          const percent = (item.total / totalSum) * 100;
          const xPos = `${accumulatedPercent}%`;
          accumulatedPercent += percent;

          return (
            <Rect
              key={index}
              x={xPos}
              y="0"
              width={`${percent}%`}
              height="100%"
              fill={item.color}
              rx={index === 0 ? 6 : index === items.length - 1 ? 6 : 0}
            />
          );
        })}
      </Svg>
    </View>
  );
}

export default function Relatorios() {
  const [period, setPeriod] = useState<PeriodType>("semana");
  const [summary, setSummary] = useState<Summary>(EMPTY_SUMMARY);
  const [growth, setGrowth] = useState<number | null>(null);
  const [topProducts, setTopProducts] = useState<TopProduct[]>([]);
  const [expensesByCategory, setExpensesByCategory] = useState<
    CategoryExpense[]
  >([]);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());

  const isCurrentMonth = useMemo(() => {
    const today = new Date();
    return (
      selectedDate.getMonth() === today.getMonth() &&
      selectedDate.getFullYear() === today.getFullYear()
    );
  }, [selectedDate]);

  // Navegar para o mês anterior
  const handlePreviousMonth = () => {
    const prev = new Date(selectedDate);
    prev.setMonth(prev.getMonth() - 1);
    setSelectedDate(prev);
  };

  // Navegar para o mês seguinte (travado até ao mês atual)
  const handleNextMonth = () => {
    if (isCurrentMonth) return;
    const next = new Date(selectedDate);
    next.setMonth(next.getMonth() + 1);
    if (next <= new Date()) {
      setSelectedDate(next);
    }
  };

  // Nome do mês formatado em português (Ex: "Setembro de 2026")
  const formattedMonthLabel = useMemo(() => {
    const rawLabel = selectedDate.toLocaleDateString("pt-AO", {
      month: "long",
      year: "numeric",
    });
    return rawLabel.charAt(0).toUpperCase() + rawLabel.slice(1);
  }, [selectedDate]);

  const loadData = useCallback(
    async (isMounted: boolean) => {
      setLoading(true);
      try {
        const filterOptions = { period, date: selectedDate };

        const [s, g, top, byCategory] = await Promise.all([
          getWorkingCapital(filterOptions),
          getGrowthPercentage(filterOptions),
          getTopProducts(filterOptions),
          getExpensesByCategory(filterOptions),
        ]);

        if (isMounted) {
          setSummary(s);
          setGrowth(g);
          setTopProducts(top);
          setExpensesByCategory(byCategory);
        }
      } catch (error) {
        console.error("Erro ao carregar dados do relatório:", error);
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    },
    [period, selectedDate],
  );

  useFocusEffect(
    useCallback(() => {
      let isMounted = true;
      loadData(isMounted);

      return () => {
        isMounted = false;
      };
    }, [loadData]),
  );

  const maxExpenseTotal = Math.max(
    ...expensesByCategory.map((e) => e.total),
    1,
  );
  const totalExpenseSum = useMemo(
    () => expensesByCategory.reduce((acc, curr) => acc + curr.total, 0),
    [expensesByCategory],
  );
  const totalProductsRevenue = useMemo(
    () => topProducts.reduce((acc, curr) => acc + curr.totalRevenue, 0),
    [topProducts],
  );

  // Cálculo Sanitizado e Preciso da Margem de Lucro (%)
  const profitMargin = useMemo(() => {
    const totalRevenue = summary.cashReceived;
    const netProfit = summary.netProfit;

    if (totalRevenue <= 0 || netProfit <= 0) {
      return "0.0";
    }

    const margin = (netProfit / totalRevenue) * 100;
    const sanitizedMargin = Math.min(Math.max(margin, 0), 100);

    return sanitizedMargin.toFixed(1);
  }, [summary.cashReceived, summary.netProfit]);

  // Pré-processamento dos itens do gráfico
  const chartCategories = useMemo(() => {
    return expensesByCategory.map((expense) => ({
      total: expense.total,
      color: CATEGORY_COLORS[expense.category] ?? theme.colors.tertiary,
    }));
  }, [expensesByCategory]);

  const { refreshing, onRefresh } = usePullRefresh(async () => {
    await loadData(true);
  });

  const handleShareWhatsApp = () => {
    const periodLabel = PERIODS.find((p) => p.value === period)?.label ?? period;
    const k = (n: number) => `Kz ${Math.round(n).toLocaleString("pt-AO")}`;
    const lines = [
      `*Resumo — ${periodLabel}* (${formattedMonthLabel})`,
      `Recebido: ${k(summary.cashReceived)}`,
      `Lucro líquido: ${k(summary.netProfit)}`,
      `Dinheiro do negócio: ${k(summary.workingCapital)}`,
    ];
    if (topProducts.length > 0) {
      lines.push("", "Mais vendidos:");
      topProducts.slice(0, 3).forEach((tp, i) => lines.push(`${i + 1}. ${tp.name}`));
    }
    openWhatsApp(null, lines.join("\n"));
  };

  const handleExportPDF = async () => {
    if (exporting) return;
    setExporting(true);

    try {
      const periodLabel =
        PERIODS.find((p) => p.value === period)?.label ?? period;

      const htmlContent = `
        <!DOCTYPE html>
        <html>
          <head>
            <meta charset="utf-8" />
            <style>
              body { font-family: Helvetica, Arial, sans-serif; padding: 24px; color: #1c1b1f; }
              h1 { font-size: 22px; margin-bottom: 4px; color: #000; }
              .subtitle { font-size: 13px; color: #666; margin-bottom: 24px; }
              .card-grid { display: flex; gap: 12px; margin-bottom: 20px; }
              .card { flex: 1; border: 1px solid #e0e0e0; padding: 12px; border-radius: 8px; }
              .card-title { font-size: 10px; font-weight: bold; color: #666; margin-bottom: 6px; }
              .card-value { font-size: 18px; font-weight: bold; }
              table { width: 100%; border-collapse: collapse; margin-top: 16px; }
              th, td { text-align: left; padding: 8px; border-bottom: 1px solid #eee; font-size: 12px; }
              th { background-color: #f5f5f5; font-size: 11px; }
              .section-title { font-size: 15px; font-weight: bold; margin-top: 24px; margin-bottom: 8px; }
            </style>
          </head>
          <body>
            <h1>Relatório Financeiro</h1>
            <div class="subtitle">Período: ${periodLabel} (${formattedMonthLabel})</div>

            <div class="card-grid">
              <div class="card">
                <div class="card-title">DINHEIRO RECEBIDO</div>
                <div class="card-value">Kz ${summary.cashReceived.toLocaleString("pt-AO")}</div>
              </div>
              <div class="card">
                <div class="card-title">LUCRO LÍQUIDO (${profitMargin}%)</div>
                <div class="card-value">Kz ${summary.netProfit.toLocaleString("pt-AO")}</div>
              </div>
              <div class="card">
                <div class="card-title">DINHEIRO DO NEGÓCIO</div>
                <div class="card-value">Kz ${summary.workingCapital.toLocaleString("pt-AO")}</div>
              </div>
            </div>

            ${
              expensesByCategory.length > 0
                ? `<div class="section-title">Gastos por Categoria</div>
                   <table>
                     <thead>
                       <tr><th>Categoria</th><th>Total</th></tr>
                     </thead>
                     <tbody>
                       ${expensesByCategory
                         .map(
                           (e) =>
                             `<tr><td>${getCategoryLabel("gasto", e.category).replace(/^[-\s]+/, "")}</td><td>Kz ${e.total.toLocaleString(
                               "pt-AO",
                             )}</td></tr>`,
                         )
                         .join("")}
                     </tbody>
                   </table>`
                : ""
            }

            ${
              topProducts.length > 0
                ? `<div class="section-title">Top Produtos</div>
                   <table>
                     <thead>
                       <tr><th>Produto</th><th>Qtd. Vendida</th><th>Total Receita</th></tr>
                     </thead>
                     <tbody>
                       ${topProducts
                         .map(
                           (p) =>
                             `<tr><td>${p.name}</td><td>${p.totalQuantity}</td><td>Kz ${p.totalRevenue.toLocaleString(
                               "pt-AO",
                             )}</td></tr>`,
                         )
                         .join("")}
                     </tbody>
                   </table>`
                : ""
            }
          </body>
        </html>
      `;

      const { uri } = await Print.printToFileAsync({ html: htmlContent });
      await Sharing.shareAsync(uri, {
        UTI: ".pdf",
        mimeType: "application/pdf",
      });
    } catch (error) {
      console.error("Erro ao exportar PDF:", error);
      Alert.alert("Erro", "Não foi possível gerar o PDF do relatório.");
    } finally {
      setExporting(false);
    }
  };

  return (
    <View style={styles.container}>
      {/* Top Header */}
      <View style={styles.header}>
        <Pressable
          style={({ pressed }) => [
            styles.headerUserBtn,
            pressed && { opacity: 0.8 },
          ]}
          onPress={() => router.back()}
          hitSlop={12}
        >
          <ArrowLeft size={22} color={theme.colors.onBackground} />
        </Pressable>
        <Text style={[styles.headerTitle, { marginLeft: 12 }]}>Relatórios</Text>

        <Pressable
          style={({ pressed }) => [
            styles.headerPdfBtn,
            { marginLeft: "auto", marginRight: 8 },
            pressed && { opacity: 0.7 },
          ]}
          onPress={handleShareWhatsApp}
          hitSlop={10}
        >
          <MessageCircle size={20} color="#25D366" />
        </Pressable>
        <Pressable
          style={({ pressed }) => [
            styles.headerPdfBtn,
            pressed && { opacity: 0.7 },
          ]}
          onPress={handleExportPDF}
          disabled={exporting}
          hitSlop={10}
        >
          {exporting ? (
            <ActivityIndicator size="small" color={theme.colors.primary} />
          ) : (
            <Download size={20} color={theme.colors.primary} />
          )}
        </Pressable>
      </View>

      <ScrollView
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[theme.colors.primary]} />}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* Filtro de Período */}
        <View style={styles.topSectionHeader}>
          <View style={styles.periodRow}>
            {PERIODS.map((p) => (
              <Pressable
                key={p.value}
                style={[
                  styles.periodChip,
                  period === p.value && styles.periodChipActive,
                ]}
                onPress={() => {
                  setPeriod(p.value);
                  setSelectedDate(new Date());
                }}
              >
                <Text
                  style={[
                    styles.periodChipText,
                    period === p.value && styles.periodChipTextActive,
                  ]}
                >
                  {p.label}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>

        {/* Controlo de Navegação quando o filtro for 'mes' */}
        {period === "mes" && (
          <View style={styles.monthSelectorRow}>
            <Pressable
              onPress={handlePreviousMonth}
              hitSlop={12}
              style={({ pressed }) => [
                styles.navBtn,
                pressed && styles.navBtnPressed,
              ]}
            >
              <ChevronLeft size={20} color={theme.colors.onBackground} />
            </Pressable>

            <Text style={styles.monthLabel}>{formattedMonthLabel}</Text>

            <Pressable
              onPress={handleNextMonth}
              disabled={isCurrentMonth}
              hitSlop={12}
              style={({ pressed }) => [
                styles.navBtn,
                pressed && styles.navBtnPressed,
                isCurrentMonth && styles.navBtnDisabled,
              ]}
            >
              <ChevronRight
                size={20}
                color={
                  isCurrentMonth
                    ? theme.colors.outline
                    : theme.colors.onBackground
                }
              />
            </Pressable>
          </View>
        )}

        {loading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={theme.colors.primary} />
          </View>
        ) : (
          <>
            {/* Card Principal: Dinheiro Recebido */}
            <View style={styles.heroCard}>
              <View style={styles.heroHeader}>
                <TrendingUp size={16} color={theme.colors.primary} />
                <Text style={styles.heroLabel}>DINHEIRO RECEBIDO</Text>
              </View>

              <View style={styles.heroValueRow}>
                <Text style={styles.heroValue}>
                  Kz {summary.cashReceived.toLocaleString("pt-AO")}
                </Text>
                {growth === null ? (
                  <Text style={styles.growthNeutralText}>Sem histórico</Text>
                ) : growth !== 0 ? (
                  <View
                    style={[
                      styles.growthBadge,
                      growth < 0 && styles.growthBadgeNegative,
                    ]}
                  >
                    <Text
                      style={[
                        styles.growthBadgeText,
                        growth < 0 && styles.growthBadgeTextNegative,
                      ]}
                    >
                      {growth > 0 ? "↑" : "↓"} {Math.abs(growth)}%
                    </Text>
                  </View>
                ) : (
                  <Text style={styles.growthNeutralText}>0%</Text>
                )}
              </View>
            </View>

            {/* Grid de Métricas Financeiras */}
            <View style={styles.metricsGrid}>
              <View style={[styles.metricCard, styles.metricCardProfit]}>
                <View style={styles.metricHeaderRow}>
                  <Text style={styles.metricLabelProfit}>LUCRO LÍQUIDO</Text>
                  <View style={styles.marginBadge}>
                    <Text style={styles.marginBadgeText}>{profitMargin}%</Text>
                  </View>
                </View>
                <Text
                  style={styles.metricValueProfit}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                >
                  Kz {summary.netProfit.toLocaleString("pt-AO")}
                </Text>
              </View>

              <View style={[styles.metricCard, styles.metricCardWorking]}>
                <Text style={styles.metricLabelWorking}>
                  DINHEIRO DO NEGÓCIO
                </Text>
                <Text
                  style={styles.metricValueWorking}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                >
                  Kz {summary.workingCapital.toLocaleString("pt-AO")}
                </Text>
              </View>
            </View>

            {/* Gastos por Categoria */}
            {expensesByCategory.length > 0 && (
              <>
                <Text style={styles.sectionTitle}>Gastos por Categoria</Text>
                <View style={styles.expensesCard}>
                  <DistributionBarChart items={chartCategories} />

                  {expensesByCategory.map((expense) => {
                    const barWidth = `${(expense.total / maxExpenseTotal) * 100}%`;
                    const percentOfTotal =
                      totalExpenseSum > 0
                        ? ((expense.total / totalExpenseSum) * 100).toFixed(0)
                        : "0";
                    const Icon = getCategoryIcon("gasto", expense.category);
                    const color =
                      CATEGORY_COLORS[expense.category] ??
                      theme.colors.tertiary;

                    const cleanCategoryName = getCategoryLabel(
                      "gasto",
                      expense.category,
                    ).replace(/^[-\s]+/, "");

                    return (
                      <View key={expense.category} style={styles.expenseItem}>
                        <View style={styles.expenseHeader}>
                          <View style={styles.expenseLeft}>
                            <Icon size={18} color={theme.colors.onBackground} />
                            <Text style={styles.expenseCategoryName}>
                              {cleanCategoryName}
                            </Text>
                          </View>
                          <View style={styles.expenseValueGroup}>
                            <Text style={styles.expenseAmountText}>
                              Kz {expense.total.toLocaleString("pt-AO")}
                            </Text>
                            <Text style={styles.expensePercentText}>
                              {percentOfTotal}%
                            </Text>
                          </View>
                        </View>

                        <View style={styles.expenseBarTrack}>
                          <View
                            style={[
                              styles.expenseBarFill,
                              {
                                width: barWidth as any,
                                backgroundColor: color,
                              },
                            ]}
                          />
                        </View>
                      </View>
                    );
                  })}
                </View>
              </>
            )}

            {/* Top Produtos Vendidos */}
            {topProducts.length > 0 && (
              <>
                <Text style={styles.sectionTitle}>Top Produtos</Text>
                <View style={styles.topProductsList}>
                  {topProducts.map((product) => {
                    const productShareNum =
                      totalProductsRevenue > 0
                        ? (product.totalRevenue / totalProductsRevenue) * 100
                        : 0;
                    const productShare = productShareNum.toFixed(0);
                    const productBarWidth = `${productShareNum}%`;

                    return (
                      <View key={product.productId} style={styles.productCard}>
                        <View style={styles.productTopRow}>
                          <View style={styles.productIconBox}>
                            <ShoppingBag
                              size={20}
                              color={theme.colors.primaryFixedDim}
                            />
                          </View>
                          <View style={styles.productInfo}>
                            <Text style={styles.productName}>
                              {product.name}
                            </Text>
                            <Text style={styles.productMeta}>
                              {product.totalQuantity}{" "}
                              {product.totalQuantity === 1
                                ? "vendido"
                                : "vendidos"}
                            </Text>
                          </View>
                          <View style={styles.productRevenueContainer}>
                            <Text style={styles.productRevenue}>
                              Kz {product.totalRevenue.toLocaleString("pt-AO")}
                            </Text>
                            <Text style={styles.productPercentText}>
                              {productShare}% do total
                            </Text>
                          </View>
                        </View>

                        <View style={styles.productBarTrack}>
                          <View
                            style={[
                              styles.productBarFill,
                              { width: productBarWidth as any },
                            ]}
                          />
                        </View>
                      </View>
                    );
                  })}
                </View>
              </>
            )}

            <ReportExtras filter={{ period, date: selectedDate }} />

            {/* Empty State */}
            {expensesByCategory.length === 0 &&
              topProducts.length === 0 &&
              summary.cashReceived === 0 && (
                <View style={styles.emptyState}>
                  <Text style={styles.emptyText}>
                    Ainda sem movimentos neste período
                  </Text>
                </View>
              )}
          </>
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
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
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
    justifyContent: "center",
    alignItems: "center",
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: theme.colors.onBackground,
    letterSpacing: -0.3,
  },
  headerPdfBtn: {
    width: 38,
    height: 38,
    borderRadius: theme.rounded.full,
    backgroundColor: theme.colors.surfaceContainerLow,
    justifyContent: "center",
    alignItems: "center",
  },
  content: {
    paddingHorizontal: theme.spacing.marginMobile,
    paddingTop: theme.spacing.stackLg,
    paddingBottom: 40,
  },
  topSectionHeader: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: theme.spacing.stackMd,
  },
  periodRow: {
    flexDirection: "row",
    gap: 8,
  },
  periodChip: {
    backgroundColor: theme.colors.surfaceContainerLow,
    borderRadius: theme.rounded.full,
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
  },
  periodChipActive: {
    backgroundColor: theme.colors.primary,
    borderColor: theme.colors.primary,
  },
  periodChipText: {
    color: theme.colors.onSurfaceVariant,
    fontSize: 13,
    fontWeight: "600",
  },
  periodChipTextActive: {
    color: theme.colors.onPrimary,
  },
  monthSelectorRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: theme.colors.surfaceContainerLow,
    borderRadius: theme.rounded.md,
    paddingHorizontal: theme.spacing.gutter,
    paddingVertical: theme.spacing.stackSm,
    marginBottom: theme.spacing.stackLg,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
  },
  navBtn: {
    width: 40,
    height: 40,
    borderRadius: theme.rounded.default,
    backgroundColor: theme.colors.surfaceContainerHighest,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
  },
  navBtnPressed: {
    backgroundColor: theme.colors.surfaceContainerHigh,
    borderColor: theme.colors.outline,
  },
  navBtnDisabled: {
    opacity: 0.38,
    backgroundColor: theme.colors.surfaceContainer,
  },
  monthLabel: {
    ...theme.typography.labelBold,
    color: theme.colors.onSurface,
  },
  loadingContainer: {
    paddingVertical: 60,
    alignItems: "center",
    justifyContent: "center",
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
    flexDirection: "row",
    alignItems: "center",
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
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  heroValue: {
    ...theme.typography.headlineLg,
    color: theme.colors.onBackground,
    fontSize: 26,
    fontWeight: "800",
  },
  growthBadge: {
    backgroundColor: "rgba(74, 222, 128, 0.15)",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: theme.rounded.full,
  },
  growthBadgeNegative: {
    backgroundColor: theme.colors.errorContainer,
  },
  growthBadgeText: {
    ...theme.typography.labelBold,
    color: theme.colors.primary,
    fontSize: 12,
  },
  growthBadgeTextNegative: {
    color: theme.colors.onErrorContainer,
  },
  growthNeutralText: {
    color: theme.colors.onSurfaceVariant,
    fontSize: 12,
  },
  metricsGrid: {
    flexDirection: "row",
    gap: theme.spacing.stackMd,
    marginBottom: theme.spacing.stackLg,
  },
  metricCard: {
    flex: 1,
    borderRadius: theme.rounded.lg,
    padding: theme.spacing.stackMd,
    borderWidth: 1,
  },
  metricHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
    gap: 4,
  },
  metricCardProfit: {
    backgroundColor: theme.colors.surfaceContainerLowest,
    borderColor: theme.colors.primary,
  },
  metricLabelProfit: {
    ...theme.typography.labelBold,
    color: theme.colors.primary,
    fontSize: 10,
    letterSpacing: 0.5,
    flexShrink: 1,
  },
  marginBadge: {
    backgroundColor: "rgba(74, 222, 128, 0.15)",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: theme.rounded.sm,
  },
  marginBadgeText: {
    fontSize: 10,
    fontWeight: "700",
    color: theme.colors.primary,
  },
  metricValueProfit: {
    ...theme.typography.headlineLg,
    color: theme.colors.primary,
    fontSize: 17,
    fontWeight: "800",
  },
  metricCardWorking: {
    backgroundColor: theme.colors.surfaceContainerLowest,
    borderColor: theme.colors.tertiary,
  },
  metricLabelWorking: {
    ...theme.typography.labelBold,
    color: theme.colors.tertiary,
    fontSize: 10,
    letterSpacing: 0.5,
    marginBottom: 8,
  },
  metricValueWorking: {
    ...theme.typography.headlineLg,
    color: theme.colors.tertiary,
    fontSize: 17,
    fontWeight: "800",
  },
  sectionTitle: {
    ...theme.typography.headlineLg,
    color: theme.colors.onBackground,
    fontSize: 18,
    fontWeight: "800",
    marginBottom: theme.spacing.stackMd,
  },
  chartContainer: {
    marginBottom: 8,
    borderRadius: 6,
    overflow: "hidden",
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
    gap: 6,
  },
  expenseHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  expenseLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  expenseCategoryName: {
    ...theme.typography.headlineMd,
    color: theme.colors.onBackground,
    fontSize: 14,
    fontWeight: "600",
  },
  expenseValueGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  expenseAmountText: {
    ...theme.typography.labelBold,
    color: theme.colors.onBackground,
    fontSize: 13,
  },
  expensePercentText: {
    fontSize: 12,
    fontWeight: "600",
    color: theme.colors.onSurfaceVariant,
  },
  expenseBarTrack: {
    height: 6,
    backgroundColor: theme.colors.surfaceContainerHigh,
    borderRadius: theme.rounded.full,
    overflow: "hidden",
  },
  expenseBarFill: {
    height: "100%",
    borderRadius: theme.rounded.full,
  },
  topProductsList: {
    gap: theme.spacing.stackSm,
  },
  productCard: {
    backgroundColor: theme.colors.surfaceContainerLowest,
    borderRadius: theme.rounded.lg,
    padding: theme.spacing.stackMd,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
    gap: 10,
  },
  productTopRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  productIconBox: {
    width: 40,
    height: 40,
    borderRadius: theme.rounded.md,
    backgroundColor: theme.colors.surfaceContainerLow,
    justifyContent: "center",
    alignItems: "center",
    marginRight: theme.spacing.stackMd,
  },
  productInfo: {
    flex: 1,
  },
  productName: {
    ...theme.typography.headlineMd,
    color: theme.colors.onBackground,
    fontSize: 14,
    fontWeight: "700",
  },
  productMeta: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
    fontSize: 12,
    marginTop: 2,
  },
  productRevenueContainer: {
    alignItems: "flex-end",
  },
  productRevenue: {
    ...theme.typography.headlineLg,
    color: theme.colors.onBackground,
    fontSize: 14,
    fontWeight: "800",
  },
  productPercentText: {
    fontSize: 11,
    color: theme.colors.onSurfaceVariant,
    marginTop: 1,
  },
  productBarTrack: {
    height: 4,
    backgroundColor: theme.colors.surfaceContainerHigh,
    borderRadius: theme.rounded.full,
    overflow: "hidden",
  },
  productBarFill: {
    height: "100%",
    backgroundColor: theme.colors.primary,
    borderRadius: theme.rounded.full,
  },
  emptyState: {
    alignItems: "center",
    paddingVertical: 40,
  },
  emptyText: {
    color: theme.colors.onSurfaceVariant,
    fontSize: 14,
  },
});
