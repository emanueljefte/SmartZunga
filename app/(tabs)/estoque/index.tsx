import { theme } from "@/src/constants/theme";
import { router, useFocusEffect } from "expo-router";
import {
  AlertCircle,
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  Layers,
  Package,
  Pencil,
  Phone,
  Plus,
  Search,
  ShoppingCart,
  Trash2,
  TrendingDown,
  TrendingUp,
  X,
} from "lucide-react-native";
import { useCallback, useRef, useState } from "react";
import {
  FlatList,
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  Vibration,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { AppAlertModal } from "@/src/components/AppAlertModal";
import { CallSupplierModal } from "@/src/components/CallSupplierModal";
import { CenteredModal } from "@/src/components/CenteredModal";
import { Skeleton } from "@/src/components/Skeleton";
import { SkeletonList } from "@/src/components/SkeletonList";
import { SuppliesList } from "@/src/components/SuppliesList";
import { UndoToast } from "@/src/components/UndoToast";
import { VoiceInputButton } from "@/src/components/VoiceInputButton";
import { getVariantTerm } from "@/src/constants/variant-terms";
import { db } from "@/src/db/client";
import { usePullRefresh } from "@/src/hooks/usePullRefresh";
import { useResetOnTabBlur } from "@/src/hooks/useResetOnTabBlur";
import { BatchRepository } from "@/src/repositories/batch.repository";
import { getAllCategories } from "@/src/repositories/product-category.repository";
import {
  fullProductName,
  ProductRepository,
} from "@/src/repositories/product.repository";
import { ParsedVoiceResult } from "@/src/services/voice-processing.service";

type ProductWithStock = {
  id: string;
  name: string;
  groupName: string | null;
  kind: "venda" | "insumo" | "complemento";
  howMade?: "revenda" | "faco_sei" | "faco_nao_sei" | null;
  trackStock: boolean;
  unit: string;
  salePrice: number;
  costPrice: number | null;
  stock: number;
  photoUri: string | null;
  categoryId: string | null;
};

type Category = { id: string; name: string };

const LOW_STOCK_THRESHOLD = 5;

type ListRow =
  | { type: "family"; key: string; name: string; items: ProductWithStock[] }
  | { type: "item"; key: string; item: ProductWithStock; indent: boolean };
const productRepo = new ProductRepository(db);

export default function Estoque() {
  const [products, setProducts] = useState<ProductWithStock[]>([]);
  const [openLevas, setOpenLevas] = useState<Set<string>>(new Set());
  const [openFamilies, setOpenFamilies] = useState<Set<string>>(new Set());
  const [familyToDelete, setFamilyToDelete] = useState<{
    name: string;
    items: ProductWithStock[];
  } | null>(null);
  const [deleting, setDeleting] = useState(false);
  // Menu de premir e manter (produto ou família) e confirmação de apagar um produto.
  const [menuProduct, setMenuProduct] = useState<ProductWithStock | null>(null);
  const [menuFamily, setMenuFamily] = useState<{
    name: string;
    items: ProductWithStock[];
  } | null>(null);
  // Apagar com "Desfazer": o produto sai da lista já, mas só é apagado quando o aviso expira.
  const [undoDelete, setUndoDelete] = useState<ProductWithStock | null>(null);
  const pendingDelete = useRef<ProductWithStock | null>(null);

  const commitDelete = useCallback(() => {
    const p = pendingDelete.current;
    pendingDelete.current = null;
    setUndoDelete(null);
    if (p) productRepo.softDelete(p.id).catch(() => {});
  }, []);

  function deleteWithUndo(p: ProductWithStock) {
    commitDelete(); // se havia outro pendente, apaga-o já
    pendingDelete.current = p;
    setProducts((l) => l.filter((x) => x.id !== p.id));
    setUndoDelete(p);
  }

  function undoDeletion() {
    const p = pendingDelete.current;
    pendingDelete.current = null;
    setUndoDelete(null);
    if (p)
      setProducts((l) =>
        [...l, p].sort((a, b) =>
          fullProductName(a).localeCompare(fullProductName(b), "pt"),
        ),
      );
  }
  const [search, setSearch] = useState("");
  const [segment, setSegment] = useState<
    "produtos" | "insumos" | "complementos"
  >("produtos");
  const [callModalProduct, setCallModalProduct] =
    useState<ProductWithStock | null>(null);
  const [loading, setLoading] = useState(true);

  const [categories, setCategories] = useState<Category[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string | "todos">(
    "todos",
  );

  // Pesquisa e categoria não sobrevivem a uma saída desta tab.
  useResetOnTabBlur(() => {
    setSearch("");
    setSelectedCategory("todos");
  });

  const fetchAll = useCallback(async () => {
    const [allProducts, allCategories, levas] = await Promise.all([
      productRepo.findAllWithStockAndCategory(),
      getAllCategories(),
      new BatchRepository(db).listOpen().catch(() => []),
    ]);
    setOpenLevas(new Set(levas.map((l) => l.productId)));

    // Ordenação: Move "Outro" / "Outros" para o final da lista de categorias
    const sortedCategories = [...allCategories].sort((a, b) => {
      const isAOther = /^outro(s)?$/i.test(a.name.trim());
      const isBOther = /^outro(s)?$/i.test(b.name.trim());
      if (isAOther) return 1;
      if (isBOther) return -1;
      return a.name.localeCompare(b.name, "pt");
    });

    setProducts(
      [...allProducts].sort((a, b) =>
        fullProductName(a).localeCompare(fullProductName(b), "pt"),
      ),
    );
    setCategories(sortedCategories);
  }, []);

  const { refreshing, onRefresh } = usePullRefresh(fetchAll);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      setLoading(true);
      fetchAll()
        .catch(() => {})
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
      return () => {
        cancelled = true;
        commitDelete();
      };
    }, [fetchAll, commitDelete]),
  );

  const handleSelectCategory = (categoryId: string) => {
    setSelectedCategory(categoryId);
    setSearch("");
  };

  /**
   * Handler do VoiceInputButton: aceita string direta ou objeto ParsedVoiceResult
   */
  const handleVoiceResult = (val: string | ParsedVoiceResult | null) => {
    if (!val) return;

    if (typeof val === "string") {
      setSearch(val);
    } else if (val.item) {
      setSearch(val.item);
    } else if (val.rawText) {
      setSearch(val.rawText);
    }

    // Ao pesquisar por voz, reseta o filtro para pesquisar em todas as categorias
    setSelectedCategory("todos");
  };

  const cleanSearch = search.trim();
  const activeCategoryObj = categories.find((c) => c.id === selectedCategory);

  const filteredProducts = products
    .filter((p) => {
      if (p.kind !== "venda") return false;
      const matchesSearch =
        cleanSearch === "" ||
        fullProductName(p).toLowerCase().includes(cleanSearch.toLowerCase());
      const matchesCategory =
        selectedCategory === "todos" || p.categoryId === selectedCategory;

      return matchesSearch && matchesCategory;
    })
    .sort((a, b) =>
      fullProductName(a).localeCompare(fullProductName(b), "pt", {
        sensitivity: "base",
      }),
    );

  // Famílias (variedades): 2+ produtos com o mesmo groupName viram UM cartão que abre.
  const listRows: ListRow[] = (() => {
    const byGroup = new Map<string, ProductWithStock[]>();
    for (const p of filteredProducts) {
      if (!p.groupName) continue;
      const k = p.groupName.trim().toLowerCase();
      byGroup.set(k, [...(byGroup.get(k) ?? []), p]);
    }
    const rows: ListRow[] = [];
    const done = new Set<string>();
    for (const p of filteredProducts) {
      const k = p.groupName?.trim().toLowerCase();
      const members = k ? byGroup.get(k) : undefined;
      if (!k || !members || members.length < 2) {
        rows.push({ type: "item", key: p.id, item: p, indent: false });
        continue;
      }
      if (done.has(k)) continue;
      done.add(k);
      rows.push({
        type: "family",
        key: `fam:${k}`,
        name: p.groupName as string,
        items: members,
      });
      // Com pesquisa activa, a família abre sozinha para mostrar o sabor encontrado.
      if (cleanSearch !== "" || openFamilies.has(k)) {
        for (const m of members)
          rows.push({ type: "item", key: m.id, item: m, indent: true });
      }
    }
    return rows;
  })();

  const toggleFamily = (name: string) =>
    setOpenFamilies((prev) => {
      const next = new Set(prev);
      const k = name.trim().toLowerCase();
      if (next.has(k)) next.delete(k);
      else next.add(k);
      return next;
    });

  // Contagem da aba activa (produtos, insumos ou complementos), com a pesquisa aplicada.
  const segKind = segment === "insumos" ? "insumo" : "complemento";
  const countText =
    segment === "produtos"
      ? filteredProducts.length
      : products.filter(
          (p) =>
            p.kind === segKind &&
            (cleanSearch === "" ||
              fullProductName(p)
                .toLowerCase()
                .includes(cleanSearch.toLowerCase())),
        ).length;

  if (loading) {
    return (
      <SafeAreaView style={styles.safeArea} edges={["top"]}>
        <View style={styles.container}>
          <View style={styles.headerTitleRow}>
            <Text style={styles.textTitle}>Estoque</Text>
          </View>
          <View style={styles.header}>
            <Skeleton width="100%" height={44} borderRadius={12} />
          </View>
          <SkeletonList count={6} />
        </View>
      </SafeAreaView>
    );
  }

  // Renderizador dinâmico de estados vazios
  const renderEmptyState = () => {
    if (products.length === 0) {
      return (
        <View style={styles.empty}>
          <View style={styles.emptyIconCircle}>
            <Package color={theme.colors.outline} size={36} />
          </View>
          <Text style={styles.emptyTitle}>Ainda não tens produtos</Text>
          <Text style={styles.emptySubtext}>
            Cadastra os teus produtos para gerir o stock e realizar vendas.
          </Text>
          <Pressable
            style={({ pressed }) => [
              styles.emptyCta,
              pressed && styles.pressedState,
            ]}
            onPress={() => router.push("/(tabs)/estoque/novo")}
          >
            <Plus color={theme.colors.onPrimary} size={20} />
            <Text style={styles.emptyCtaText}>Adicionar Primeiro Produto</Text>
          </Pressable>
        </View>
      );
    }

    if (cleanSearch.length > 0) {
      return (
        <View style={styles.noResults}>
          <Text style={styles.noResultsText}>
            Nenhum produto encontrado para "{cleanSearch}"
          </Text>
          <Pressable
            style={({ pressed }) => [
              styles.createProductBtn,
              pressed && styles.pressedState,
            ]}
            onPress={() =>
              router.push({
                pathname: "/(tabs)/estoque/novo",
                params: { prefillName: cleanSearch },
              })
            }
          >
            <Plus size={16} color={theme.colors.primary} />
            <Text style={styles.createProductBtnText}>
              Cadastrar "{cleanSearch}" como novo produto
            </Text>
          </Pressable>
        </View>
      );
    }

    return (
      <View style={styles.noResults}>
        <View style={styles.emptyIconCircle}>
          <Package color={theme.colors.outline} size={32} />
        </View>
        <Text style={styles.emptyTitle}>
          Sem produtos em "{activeCategoryObj?.name ?? "esta categoria"}"
        </Text>
        <Text style={styles.emptySubtext}>
          Ainda não cadastraste nenhum produto para esta categoria.
        </Text>
        <Pressable
          style={({ pressed }) => [
            styles.createProductBtn,
            pressed && styles.pressedState,
          ]}
          onPress={() =>
            router.push({
              pathname: "/(tabs)/estoque/novo",
              params: {
                catId:
                  selectedCategory !== "todos" ? selectedCategory : undefined,
              },
            })
          }
        >
          <Plus size={16} color={theme.colors.primary} />
          <Text style={styles.createProductBtnText}>
            Adicionar produto a {activeCategoryObj?.name ?? "esta categoria"}
          </Text>
        </Pressable>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <View style={styles.container}>
        {/* Top Header */}
        <View style={styles.headerTitleRow}>
          <Text style={styles.textTitle}>Estoque</Text>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <Pressable
              style={({ pressed }) => [
                styles.bulkBtn,
                pressed && styles.pressedState,
              ]}
              onPress={() => router.push("/(tabs)/estoque/compra")}
              hitSlop={8}
            >
              <ShoppingCart size={14} color={theme.colors.primary} />
              <Text style={styles.bulkBtnText}>Compra conjunta</Text>
            </Pressable>
            <Text style={styles.productCountBadge}>
              {countText} {countText === 1 ? "item" : "itens"}
            </Text>
          </View>
        </View>

        {/* Campo de Pesquisa com Botão de Voz */}
        <View style={styles.header}>
          <View style={styles.searchBox}>
            <Search color={theme.colors.outline} size={20} />
            <TextInput
              style={styles.searchInput}
              placeholder={
                segment === "produtos" ? "Procurar produto..." : "Procurar..."
              }
              placeholderTextColor={theme.colors.placeholder}
              value={search}
              onChangeText={setSearch}
              clearButtonMode="never"
            />
            {search.length > 0 && (
              <Pressable onPress={() => setSearch("")} hitSlop={12}>
                <X size={18} color={theme.colors.outline} />
              </Pressable>
            )}
          </View>
          <VoiceInputButton
            onResult={handleVoiceResult}
            size={44}
            context="estoque"
          />
        </View>

        {/* Separadores: Produtos | Insumos | Complementos */}
        <View
          style={{
            flexDirection: "row",
            gap: 8,
            paddingHorizontal: 16,
            paddingVertical: 8,
          }}
        >
          {(
            [
              ["produtos", "Produtos"],
              ["insumos", "Insumos"],
              ["complementos", "Complementos"],
            ] as const
          ).map(([key, label]) => (
            <Pressable
              key={key}
              onPress={() => setSegment(key)}
              style={{
                flex: 1,
                alignItems: "center",
                paddingVertical: 10,
                borderRadius: 12,
                backgroundColor:
                  segment === key
                    ? theme.colors.primary
                    : theme.colors.surfaceContainerLow,
              }}
            >
              <Text
                style={{
                  fontWeight: "800",
                  fontSize: 13,
                  color:
                    segment === key
                      ? theme.colors.onPrimary
                      : theme.colors.onSurface,
                }}
              >
                {label}
              </Text>
            </Pressable>
          ))}
        </View>

        {segment !== "produtos" ? (
          <SuppliesList
            kind={segment === "insumos" ? "insumo" : "complemento"}
            search={search}
          />
        ) : (
          <>
            {/* Filtro de Categorias Horizontal */}
            {categories.length > 0 && (
              <View style={styles.categoriesWrapper}>
                <ScrollView
                  horizontal
                  keyboardShouldPersistTaps="handled"
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.categoriesList}
                >
                  <Pressable
                    style={({ pressed }) => [
                      styles.categoryChip,
                      selectedCategory === "todos" && styles.categoryChipActive,
                      pressed && styles.pressedState,
                    ]}
                    onPress={() => handleSelectCategory("todos")}
                  >
                    <Text
                      style={[
                        styles.categoryText,
                        selectedCategory === "todos" &&
                          styles.categoryTextActive,
                      ]}
                    >
                      Todos
                    </Text>
                  </Pressable>
                  {categories.map((cat) => {
                    const isActive = selectedCategory === cat.id;
                    return (
                      <Pressable
                        key={cat.id}
                        style={({ pressed }) => [
                          styles.categoryChip,
                          isActive && styles.categoryChipActive,
                          pressed && styles.pressedState,
                        ]}
                        onPress={() => handleSelectCategory(cat.id)}
                      >
                        <Text
                          style={[
                            styles.categoryText,
                            isActive && styles.categoryTextActive,
                          ]}
                        >
                          {cat.name}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>
            )}

            {/* Lista Principal de Produtos */}
            <FlatList
              refreshControl={
                <RefreshControl
                  refreshing={refreshing}
                  onRefresh={onRefresh}
                  colors={[theme.colors.primary]}
                />
              }
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
              data={listRows}
              keyExtractor={(row) => row.key}
              removeClippedSubviews={true}
              maxToRenderPerBatch={10}
              windowSize={5}
              initialNumToRender={8}
              contentContainerStyle={styles.list}
              showsVerticalScrollIndicator={false}
              ListEmptyComponent={renderEmptyState()}
              renderItem={({ item: row }) => {
                if (row.type === "family") {
                  const k = row.name.trim().toLowerCase();
                  const open = cleanSearch !== "" || openFamilies.has(k);
                  const tracked = row.items.filter((m) => m.trackStock);
                  const total = tracked.reduce((sum, m) => sum + m.stock, 0);
                  const low = tracked.filter(
                    (m) => m.stock <= LOW_STOCK_THRESHOLD,
                  ).length;
                  const prices = row.items.map((m) => m.salePrice);
                  const minP = Math.min(...prices);
                  const maxP = Math.max(...prices);
                  return (
                    <Pressable
                      style={({ pressed }) => [
                        styles.card,
                        styles.familyCard,
                        low > 0 && styles.cardLowStock,
                        pressed && styles.pressedCard,
                      ]}
                      onPress={() => toggleFamily(row.name)}
                      onLongPress={() => {
                        Vibration.vibrate(15);
                        setMenuFamily({ name: row.name, items: row.items });
                      }}
                      delayLongPress={350}
                    >
                      <View style={styles.cardHeader}>
                        <View style={styles.thumbPlaceholder}>
                          <Layers color={theme.colors.primary} size={26} />
                        </View>
                        <View style={styles.cardInfo}>
                          <View style={styles.cardTopLine}>
                            <Text style={styles.productName} numberOfLines={1}>
                              {row.name}
                            </Text>
                            <View
                              style={{
                                flexDirection: "row",
                                alignItems: "center",
                                gap: 12,
                              }}
                            >
                              <Pressable
                                hitSlop={10}
                                onPress={() =>
                                  router.push({
                                    pathname: "/(tabs)/estoque/familia",
                                    params: { groupName: row.name },
                                  })
                                }
                              >
                                <Plus size={20} color={theme.colors.primary} />
                              </Pressable>
                              <Pressable
                                hitSlop={10}
                                onPress={() =>
                                  setFamilyToDelete({
                                    name: row.name,
                                    items: row.items,
                                  })
                                }
                              >
                                <Trash2 size={18} color={theme.colors.error} />
                              </Pressable>
                              {open ? (
                                <ChevronDown
                                  size={20}
                                  color={theme.colors.outline}
                                />
                              ) : (
                                <ChevronRight
                                  size={20}
                                  color={theme.colors.outline}
                                />
                              )}
                            </View>
                          </View>
                          <Text style={styles.costText}>
                            {row.items.length}{" "}
                            {
                              getVariantTerm(
                                categories.find(
                                  (c) => c.id === row.items[0].categoryId,
                                )?.name,
                              ).many
                            }{" "}
                            ·{" "}
                            {minP === maxP
                              ? `${minP.toLocaleString("pt-AO")} Kz`
                              : `${minP.toLocaleString("pt-AO")} – ${maxP.toLocaleString("pt-AO")} Kz`}
                          </Text>
                          <View style={styles.stockBadgeRow}>
                            {tracked.length > 0 && (
                              <Text style={styles.stockQuantity}>
                                {Math.round(total * 1000) / 1000} un. no total
                              </Text>
                            )}
                            {low > 0 && (
                              <View
                                style={[styles.statusTag, styles.statusTagLow]}
                              >
                                <AlertTriangle
                                  size={12}
                                  color={theme.colors.primary}
                                />
                                <Text style={styles.statusTextLow}>
                                  {low} com stock baixo
                                </Text>
                              </View>
                            )}
                          </View>
                        </View>
                      </View>
                    </Pressable>
                  );
                }
                const item = row.item;
                const isLowStock =
                  item.trackStock && item.stock <= LOW_STOCK_THRESHOLD;
                const profit =
                  item.costPrice !== null
                    ? item.salePrice - item.costPrice
                    : null;

                return (
                  <Pressable
                    style={({ pressed }) => [
                      styles.card,
                      row.indent && styles.cardIndent,
                      isLowStock && styles.cardLowStock,
                      pressed && styles.pressedCard,
                    ]}
                    onPress={() =>
                      router.push(`/(tabs)/estoque/produto/${item.id}`)
                    }
                    onLongPress={() => {
                      Vibration.vibrate(15);
                      setMenuProduct(item);
                    }}
                    delayLongPress={350}
                  >
                    <View style={styles.cardHeader}>
                      {item.photoUri ? (
                        <Image
                          source={{ uri: item.photoUri }}
                          style={styles.thumb}
                          resizeMethod="resize"
                        />
                      ) : (
                        <View style={styles.thumbPlaceholder}>
                          <Package color={theme.colors.outline} size={26} />
                        </View>
                      )}

                      <View style={styles.cardInfo}>
                        <View style={styles.cardTopLine}>
                          <Text style={styles.productName} numberOfLines={1}>
                            {fullProductName(item)}
                          </Text>
                          <Text style={styles.priceText}>
                            {item.salePrice.toLocaleString("pt-AO")} Kz
                          </Text>
                        </View>

                        {/* Exibição do Custo de Aquisição e Ganho/Lucro */}
                        <View style={styles.financialDetailsRow}>
                          <Text style={styles.costText}>
                            Custo:{" "}
                            {item.costPrice !== null
                              ? `${item.costPrice.toLocaleString("pt-AO")} Kz`
                              : "Não def."}
                          </Text>

                          {profit !== null ? (
                            profit >= 0 ? (
                              <View style={styles.profitBadge}>
                                <TrendingUp size={11} color="#2e7d32" />
                                <Text style={styles.profitText}>
                                  Ganho por un.: +
                                  {Math.round(profit).toLocaleString("pt-AO")}{" "}
                                  Kz
                                </Text>
                              </View>
                            ) : (
                              <View style={styles.lossBadge}>
                                <TrendingDown
                                  size={11}
                                  color={theme.colors.error}
                                />
                                <Text style={styles.lossText}>
                                  Prejuízo por un.:{" "}
                                  {Math.round(profit).toLocaleString("pt-AO")}{" "}
                                  Kz
                                </Text>
                              </View>
                            )
                          ) : (
                            <View style={styles.noCostTag}>
                              <AlertCircle
                                size={10}
                                color={theme.colors.tertiary}
                              />
                              <Text style={styles.noCostText}>Sem custo</Text>
                            </View>
                          )}
                        </View>

                        <View style={styles.stockBadgeRow}>
                          {!item.trackStock &&
                          item.kind === "venda" &&
                          item.howMade === "faco_nao_sei" ? (
                            openLevas.has(item.id) ? (
                              <View
                                style={[styles.statusTag, styles.statusTagOk]}
                              >
                                <View style={styles.statusDotOk} />
                                <Text style={styles.statusTextOk}>
                                  Leva em curso
                                </Text>
                              </View>
                            ) : (
                              <View
                                style={[styles.statusTag, styles.statusTagLow]}
                              >
                                <AlertTriangle
                                  size={12}
                                  color={theme.colors.primary}
                                />
                                <Text style={styles.statusTextLow}>
                                  Sem leva aberta
                                </Text>
                              </View>
                            )
                          ) : !item.trackStock ? (
                            <View
                              style={[styles.statusTag, styles.statusTagOk]}
                            >
                              <Text style={styles.statusTextOk}>
                                Sem controlo de stock
                              </Text>
                            </View>
                          ) : isLowStock ? (
                            <View
                              style={[styles.statusTag, styles.statusTagLow]}
                            >
                              <AlertTriangle
                                size={12}
                                color={theme.colors.primary}
                              />
                              <Text style={styles.statusTextLow}>
                                Stock Baixo
                              </Text>
                            </View>
                          ) : (
                            <View
                              style={[styles.statusTag, styles.statusTagOk]}
                            >
                              <View style={styles.statusDotOk} />
                              <Text style={styles.statusTextOk}>Em Stock</Text>
                            </View>
                          )}

                          {item.kind !== "venda" && (
                            <Text style={styles.stockQuantity}>
                              {item.kind === "insumo"
                                ? "Insumo · "
                                : "Complemento · "}
                            </Text>
                          )}
                          {item.trackStock && (
                            <Text style={styles.stockQuantity}>
                              {Math.round(item.stock * 1000) / 1000} {item.unit}
                            </Text>
                          )}
                        </View>
                      </View>
                    </View>

                    {isLowStock && (
                      <Pressable
                        style={({ pressed }) => [
                          styles.callSupplierBtn,
                          pressed && styles.pressedState,
                        ]}
                        onPress={() => setCallModalProduct(item)}
                      >
                        <Phone size={16} color={theme.colors.onSurface} />
                        <Text style={styles.callSupplierText}>
                          Ligar ao Fornecedor
                        </Text>
                      </Pressable>
                    )}
                  </Pressable>
                );
              }}
            />

            {/* Floating Action Button (FAB) */}
            {segment === "produtos" && products.length > 0 && (
              <Pressable
                style={({ pressed }) => [
                  styles.fab,
                  pressed && styles.pressedFab,
                ]}
                onPress={() => router.push("/(tabs)/estoque/novo")}
              >
                <Plus color={theme.colors.onPrimary} size={22} />
                <Text style={styles.fabText}>Novo Produto</Text>
              </Pressable>
            )}
          </>
        )}

        <CallSupplierModal
          visible={!!callModalProduct}
          productId={callModalProduct?.id ?? null}
          productName={callModalProduct?.name}
          onClose={() => setCallModalProduct(null)}
        />
      </View>
      {/* Menu de premir e manter */}
      <CenteredModal
        visible={!!menuProduct}
        onClose={() => setMenuProduct(null)}
        maxWidth={340}
      >
        <View style={styles.menuCard}>
          <Text style={styles.menuTitle} numberOfLines={2}>
            {menuProduct ? fullProductName(menuProduct) : ""}
          </Text>
          <Pressable
            style={({ pressed }) => [
              styles.menuRow,
              pressed && styles.pressedState,
            ]}
            onPress={() => {
              const id = menuProduct?.id;
              setMenuProduct(null);
              if (id) router.push(`/(tabs)/estoque/produto/${id}`);
            }}
          >
            <Package size={20} color={theme.colors.onSurface} />
            <Text style={styles.menuText}>Abrir</Text>
          </Pressable>
          <Pressable
            style={({ pressed }) => [
              styles.menuRow,
              pressed && styles.pressedState,
            ]}
            onPress={() => {
              const id = menuProduct?.id;
              setMenuProduct(null);
              if (id) router.push(`/(tabs)/estoque/produto/editar?id=${id}`);
            }}
          >
            <Pencil size={20} color={theme.colors.primary} />
            <Text style={styles.menuText}>Editar</Text>
          </Pressable>
          <Pressable
            style={({ pressed }) => [
              styles.menuRow,
              pressed && styles.pressedState,
            ]}
            onPress={() => {
              const p = menuProduct;
              setMenuProduct(null);
              if (p) deleteWithUndo(p);
            }}
          >
            <Trash2 size={20} color={theme.colors.error} />
            <Text style={[styles.menuText, { color: theme.colors.error }]}>
              Apagar
            </Text>
          </Pressable>
        </View>
      </CenteredModal>

      <CenteredModal
        visible={!!menuFamily}
        onClose={() => setMenuFamily(null)}
        maxWidth={340}
      >
        <View style={styles.menuCard}>
          <Text style={styles.menuTitle} numberOfLines={2}>
            {menuFamily?.name ?? ""}
          </Text>
          <Pressable
            style={({ pressed }) => [
              styles.menuRow,
              pressed && styles.pressedState,
            ]}
            onPress={() => {
              const name = menuFamily?.name;
              setMenuFamily(null);
              if (name)
                router.push({
                  pathname: "/(tabs)/estoque/familia",
                  params: { groupName: name },
                });
            }}
          >
            <Pencil size={20} color={theme.colors.primary} />
            <Text style={styles.menuText}>
              {menuFamily
                ? `Gerir ${getVariantTerm(categories.find((c) => c.id === menuFamily.items[0]?.categoryId)?.name).many}`
                : "Gerir"}
            </Text>
          </Pressable>
          <Pressable
            style={({ pressed }) => [
              styles.menuRow,
              pressed && styles.pressedState,
            ]}
            onPress={() => {
              const f = menuFamily;
              setMenuFamily(null);
              if (f) setFamilyToDelete(f);
            }}
          >
            <Trash2 size={20} color={theme.colors.error} />
            <Text style={[styles.menuText, { color: theme.colors.error }]}>
              Apagar tudo
            </Text>
          </Pressable>
        </View>
      </CenteredModal>

      {undoDelete && (
        <UndoToast
          key={undoDelete.id}
          visible
          message={`"${fullProductName(undoDelete)}" apagado`}
          onUndo={undoDeletion}
          onExpire={commitDelete}
          style={{ bottom: 96 }}
        />
      )}
      <AppAlertModal
        visible={!!familyToDelete}
        type="danger"
        title={`Eliminar "${familyToDelete?.name ?? ""}"?`}
        message={`Vão ser eliminados ${familyToDelete?.items.length ?? 0} itens desta família. O histórico de faturas já emitidas não é afetado, mas deixam de aparecer no stock.`}
        showCancel
        confirmText={deleting ? "A eliminar..." : "Eliminar tudo"}
        cancelText="Cancelar"
        onCancel={() => !deleting && setFamilyToDelete(null)}
        onConfirm={async () => {
          if (!familyToDelete || deleting) return;
          setDeleting(true);
          try {
            for (const m of familyToDelete.items)
              await productRepo.softDelete(m.id);
            const gone = new Set(familyToDelete.items.map((m) => m.id));
            setProducts((l) => l.filter((p) => !gone.has(p.id)));
          } finally {
            setDeleting(false);
            setFamilyToDelete(null);
          }
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  menuCard: {
    backgroundColor: theme.colors.surfaceContainerLowest,
    borderRadius: 20,
    padding: 8,
  },
  menuTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: theme.colors.onBackground,
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 8,
  },
  menuRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingHorizontal: 14,
    height: 52,
    borderRadius: 12,
  },
  menuText: {
    fontSize: 16,
    fontWeight: "600",
    color: theme.colors.onBackground,
  },
  safeArea: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  bulkBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: theme.colors.primary,
  },
  bulkBtnText: { color: theme.colors.primary, fontSize: 12, fontWeight: "700" },
  headerTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 8,
  },
  textTitle: {
    ...theme.typography.headlineMd,
    color: theme.colors.onBackground,
    fontSize: 22,
    fontWeight: "700",
  },
  productCountBadge: {
    ...theme.typography.labelBold,
    color: theme.colors.onSurfaceVariant,
    fontSize: 12,
    backgroundColor: theme.colors.surfaceContainerLow,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: theme.rounded.full,
  },
  header: {
    flexDirection: "row",
    gap: 10,
    paddingHorizontal: 20,
    alignItems: "center",
  },
  searchBox: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: theme.colors.surfaceContainerLow,
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 44,
  },
  searchInput: {
    flex: 1,
    ...theme.typography.bodyMd,
    color: theme.colors.onBackground,
    paddingVertical: 0,
    marginLeft: 8,
  },
  categoriesWrapper: {
    marginVertical: 12,
  },
  categoriesList: {
    paddingHorizontal: 20,
    gap: 8,
  },
  categoryChip: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: theme.rounded.full,
    backgroundColor: theme.colors.surfaceContainerLow,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
  },
  categoryChipActive: {
    backgroundColor: theme.colors.primaryContainer,
    borderColor: theme.colors.primary,
  },
  categoryText: {
    ...theme.typography.labelBold,
    color: theme.colors.onSurfaceVariant,
    fontSize: 13,
  },
  categoryTextActive: {
    color: theme.colors.onPrimaryContainer,
  },
  list: {
    paddingHorizontal: 20,
    paddingTop: 4,
    paddingBottom: 110,
  },
  card: {
    backgroundColor: theme.colors.surfaceContainerLowest,
    borderRadius: theme.rounded.md,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
  },
  familyCard: { borderLeftWidth: 4, borderLeftColor: theme.colors.primary },
  cardIndent: { marginLeft: 18 },
  cardLowStock: {
    borderColor: theme.colors.primaryContainer,
    backgroundColor: theme.colors.surfaceContainerLowest,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
  },
  thumb: {
    width: 64,
    height: 64,
    borderRadius: theme.rounded.default,
  },
  thumbPlaceholder: {
    width: 64,
    height: 64,
    borderRadius: theme.rounded.default,
    backgroundColor: theme.colors.surfaceContainerHigh,
    justifyContent: "center",
    alignItems: "center",
  },
  cardInfo: {
    flex: 1,
    marginLeft: 12,
  },
  cardTopLine: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 2,
  },
  productName: {
    ...theme.typography.headlineMd,
    color: theme.colors.onBackground,
    fontSize: 16,
    fontWeight: "600",
    flex: 1,
    marginRight: 8,
  },
  priceText: {
    ...theme.typography.labelBold,
    color: theme.colors.primary,
    fontSize: 15,
  },
  financialDetailsRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 6,
  },
  costText: {
    fontSize: 12,
    color: theme.colors.onSurfaceVariant,
  },
  profitBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(46, 125, 50, 0.12)",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    gap: 3,
  },
  profitText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#2e7d32",
  },
  noCostTag: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  noCostText: {
    color: theme.colors.tertiary,
    fontSize: 11,
    fontWeight: "500",
  },
  stockBadgeRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 2,
  },
  statusTag: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: theme.rounded.full,
    gap: 4,
  },
  statusTagOk: {
    backgroundColor: "rgba(46, 125, 50, 0.12)",
  },
  statusDotOk: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "#2e7d32",
  },
  statusTextOk: {
    ...theme.typography.labelBold,
    color: "#2e7d32",
    fontSize: 11,
  },
  statusTagLow: {
    backgroundColor: theme.colors.primaryFixed,
  },
  statusTextLow: {
    ...theme.typography.labelBold,
    color: theme.colors.primary,
    fontSize: 11,
  },
  stockQuantity: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
    fontSize: 13,
    fontWeight: "500",
  },
  callSupplierBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: theme.colors.surfaceContainerLow,
    borderRadius: theme.rounded.default,
    height: 40,
    marginTop: 10,
    gap: 8,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
  },
  callSupplierText: {
    ...theme.typography.labelBold,
    color: theme.colors.onBackground,
    fontSize: 13,
  },
  empty: {
    paddingVertical: 60,
    alignItems: "center",
    paddingHorizontal: 20,
    gap: 12,
  },
  emptyIconCircle: {
    width: 64,
    height: 64,
    borderRadius: theme.rounded.full,
    backgroundColor: theme.colors.surfaceContainerLow,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 4,
  },
  emptyTitle: {
    ...theme.typography.headlineMd,
    color: theme.colors.onBackground,
    fontSize: 18,
    textAlign: "center",
  },
  emptySubtext: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
    textAlign: "center",
    fontSize: 14,
  },
  emptyCta: {
    height: 48,
    backgroundColor: theme.colors.primary,
    borderRadius: theme.rounded.full,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 20,
    gap: 8,
    marginTop: 8,
  },
  emptyCtaText: {
    ...theme.typography.mobileAction,
    color: theme.colors.onPrimary,
    fontSize: 14,
  },
  fab: {
    position: "absolute",
    bottom: 24,
    right: 20,
    height: 52,
    paddingHorizontal: 20,
    borderRadius: theme.rounded.full,
    backgroundColor: theme.colors.primary,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    elevation: 4,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
  },
  fabText: {
    ...theme.typography.mobileAction,
    color: theme.colors.onPrimary,
    fontSize: 15,
  },
  noResults: {
    alignItems: "center",
    paddingVertical: 40,
    paddingHorizontal: 20,
    gap: 12,
  },
  noResultsText: {
    color: theme.colors.onSurfaceVariant,
    fontSize: 14,
    textAlign: "center",
  },
  createProductBtn: {
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    backgroundColor: theme.colors.surfaceContainerLow,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 16,
  },
  createProductBtnText: {
    color: theme.colors.primary,
    fontSize: 13,
    fontWeight: "600",
  },
  pressedState: {
    opacity: 0.75,
  },
  pressedCard: {
    opacity: 0.9,
    backgroundColor: theme.colors.surfaceContainerLow,
  },
  pressedFab: {
    opacity: 0.85,
    transform: [{ scale: 0.98 }],
  },
  lossBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: theme.colors.errorContainer ?? "rgba(228, 87, 46, 0.12)",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    gap: 3,
  },
  lossText: {
    fontSize: 11,
    fontWeight: "700",
    color: theme.colors.error,
  },
});
