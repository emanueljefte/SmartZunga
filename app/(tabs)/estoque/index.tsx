import { theme } from '@/src/constants/theme';
import { router, useFocusEffect } from 'expo-router';
import {
  AlertCircle,
  AlertTriangle,
  Package,
  Phone,
  Plus,
  Search,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react-native';
import { useCallback, useState } from 'react';
import {
  FlatList,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CallSupplierModal } from '@/src/components/CallSupplierModal';
import { Skeleton } from '@/src/components/Skeleton';
import { SkeletonList } from '@/src/components/SkeletonList';
import { VoiceInputButton } from '@/src/components/VoiceInputButton';
import { db } from '@/src/db/client';
import { getAllCategories } from '@/src/repositories/product-category.repository';
import { ProductRepository } from '@/src/repositories/product.repository';
import { ParsedVoiceResult } from '@/src/services/voice-processing.service';

type ProductWithStock = {
  id: string;
  name: string;
  unit: string;
  salePrice: number;
  costPrice: number | null;
  stock: number;
  photoUri: string | null;
  categoryId: string | null;
};

type Category = { id: string; name: string };

const LOW_STOCK_THRESHOLD = 5;
const productRepo = new ProductRepository(db);

export default function Estoque() {
  const [products, setProducts] = useState<ProductWithStock[]>([]);
  const [search, setSearch] = useState('');
  const [callModalProduct, setCallModalProduct] = useState<ProductWithStock | null>(null);
  const [loading, setLoading] = useState(true);

  const [categories, setCategories] = useState<Category[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string | 'todos'>('todos');

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      setLoading(true);

      Promise.all([
        productRepo.findAllWithStockAndCategory(),
        getAllCategories(),
      ])
        .then(([allProducts, allCategories]) => {
          if (cancelled) return;

          // Ordenação: Move "Outro" / "Outros" para o final da lista de categorias
          const sortedCategories = [...allCategories].sort((a, b) => {
            const isAOther = /^outro(s)?$/i.test(a.name.trim());
            const isBOther = /^outro(s)?$/i.test(b.name.trim());

            if (isAOther) return 1;
            if (isBOther) return -1;
            return a.name.localeCompare(b.name, 'pt');
          });

          setProducts(allProducts);
          setCategories(sortedCategories);
          setLoading(false);
        })
        .catch(() => {
          if (!cancelled) setLoading(false);
        });

      return () => {
        cancelled = true;
      };
    }, [])
  );

  const handleSelectCategory = (categoryId: string) => {
    setSelectedCategory(categoryId);
    setSearch('');
  };

  /**
   * Handler do VoiceInputButton: aceita string direta ou objeto ParsedVoiceResult
   */
  const handleVoiceResult = (val: string | ParsedVoiceResult | null) => {
    if (!val) return;

    if (typeof val === 'string') {
      setSearch(val);
    } else if (val.item) {
      setSearch(val.item);
    } else if (val.rawText) {
      setSearch(val.rawText);
    }

    // Ao pesquisar por voz, reseta o filtro para pesquisar em todas as categorias
    setSelectedCategory('todos');
  };

  const cleanSearch = search.trim();
  const activeCategoryObj = categories.find((c) => c.id === selectedCategory);

  const filteredProducts = products.filter((p) => {
    const matchesSearch =
      cleanSearch === '' || p.name.toLowerCase().includes(cleanSearch.toLowerCase());
    const matchesCategory =
      selectedCategory === 'todos' || p.categoryId === selectedCategory;

    return matchesSearch && matchesCategory;
  });

  if (loading) {
    return (
      <SafeAreaView style={styles.safeArea}>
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
            style={({ pressed }) => [styles.emptyCta, pressed && styles.pressedState]}
            onPress={() => router.push('/(tabs)/estoque/novo')}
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
            style={({ pressed }) => [styles.createProductBtn, pressed && styles.pressedState]}
            onPress={() =>
              router.push({
                pathname: '/(tabs)/estoque/novo',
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
          Sem produtos em "{activeCategoryObj?.name ?? 'esta categoria'}"
        </Text>
        <Text style={styles.emptySubtext}>
          Ainda não cadastraste nenhum produto para esta categoria.
        </Text>
        <Pressable
          style={({ pressed }) => [styles.createProductBtn, pressed && styles.pressedState]}
          onPress={() =>
            router.push({
              pathname: '/(tabs)/estoque/novo',
              params: {
                catId: selectedCategory !== 'todos' ? selectedCategory : undefined,
              },
            })
          }
        >
          <Plus size={16} color={theme.colors.primary} />
          <Text style={styles.createProductBtnText}>
            Adicionar produto a {activeCategoryObj?.name ?? 'esta categoria'}
          </Text>
        </Pressable>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.container}>
        {/* Top Header */}
        <View style={styles.headerTitleRow}>
          <Text style={styles.textTitle}>Estoque</Text>
          <Text style={styles.productCountBadge}>{filteredProducts.length} itens</Text>
        </View>

        {/* Campo de Pesquisa com Botão de Voz */}
        <View style={styles.header}>
          <View style={styles.searchBox}>
            <Search color={theme.colors.outline} size={20} />
            <TextInput
              style={styles.searchInput}
              placeholder="Procurar produto..."
              placeholderTextColor={theme.colors.outline}
              value={search}
              onChangeText={setSearch}
              clearButtonMode="never"
            />
            {search.length > 0 && (
              <Pressable onPress={() => setSearch('')} hitSlop={12}>
                <X size={18} color={theme.colors.outline} />
              </Pressable>
            )}
          </View>
          <VoiceInputButton onResult={handleVoiceResult} size={44} />
        </View>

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
                  selectedCategory === 'todos' && styles.categoryChipActive,
                  pressed && styles.pressedState,
                ]}
                onPress={() => handleSelectCategory('todos')}
              >
                <Text
                  style={[
                    styles.categoryText,
                    selectedCategory === 'todos' && styles.categoryTextActive,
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
                    <Text style={[styles.categoryText, isActive && styles.categoryTextActive]}>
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
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          data={filteredProducts}
          keyExtractor={(item) => item.id}
          removeClippedSubviews={true}
          maxToRenderPerBatch={10}
          windowSize={5}
          initialNumToRender={8}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={renderEmptyState()}
          renderItem={({ item }) => {
            const isLowStock = item.stock <= LOW_STOCK_THRESHOLD;
            const profit = item.costPrice !== null ? item.salePrice - item.costPrice : null;

            return (
              <Pressable
                style={({ pressed }) => [
                  styles.card,
                  isLowStock && styles.cardLowStock,
                  pressed && styles.pressedCard,
                ]}
                onPress={() => router.push(`/(tabs)/estoque/produto/${item.id}`)}
              >
                <View style={styles.cardHeader}>
                  {item.photoUri ? (
                    <Image source={{ uri: item.photoUri }} style={styles.thumb} />
                  ) : (
                    <View style={styles.thumbPlaceholder}>
                      <Package color={theme.colors.outline} size={26} />
                    </View>
                  )}

                  <View style={styles.cardInfo}>
                    <View style={styles.cardTopLine}>
                      <Text style={styles.productName} numberOfLines={1}>
                        {item.name}
                      </Text>
                      <Text style={styles.priceText}>
                        {item.salePrice.toLocaleString('pt-AO')} Kz
                      </Text>
                    </View>

                    {/* Exibição do Custo de Aquisição e Ganho/Lucro */}
                    <View style={styles.financialDetailsRow}>
                      <Text style={styles.costText}>
                        Custo: {item.costPrice !== null ? `${item.costPrice.toLocaleString('pt-AO')} Kz` : 'Não def.'}
                      </Text>

                      {profit !== null ? (
                        profit >= 0 ? (
                          // Ganho (Lucro)
                          <View style={styles.profitBadge}>
                            <TrendingUp size={11} color="#2e7d32" />
                            <Text style={styles.profitText}>
                              Ganho: +{profit.toLocaleString('pt-AO')} Kz
                            </Text>
                          </View>
                        ) : (
                          // Prejuízo (Perda)
                          <View style={styles.lossBadge}>
                            <TrendingDown size={11} color={theme.colors.error} />
                            <Text style={styles.lossText}>
                              Prejuízo: {profit.toLocaleString('pt-AO')} Kz
                            </Text>
                          </View>
                        )
                      ) : (
                        <View style={styles.noCostTag}>
                          <AlertCircle size={10} color={theme.colors.tertiary} />
                          <Text style={styles.noCostText}>Sem custo</Text>
                        </View>
                      )}
                    </View>

                    <View style={styles.stockBadgeRow}>
                      {isLowStock ? (
                        <View style={[styles.statusTag, styles.statusTagLow]}>
                          <AlertTriangle size={12} color={theme.colors.primary} />
                          <Text style={styles.statusTextLow}>Stock Baixo</Text>
                        </View>
                      ) : (
                        <View style={[styles.statusTag, styles.statusTagOk]}>
                          <View style={styles.statusDotOk} />
                          <Text style={styles.statusTextOk}>Em Stock</Text>
                        </View>
                      )}

                      <Text style={styles.stockQuantity}>
                        {item.stock} {item.unit}
                      </Text>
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
                    <Text style={styles.callSupplierText}>Ligar ao Fornecedor</Text>
                  </Pressable>
                )}
              </Pressable>
            );
          }}
        />

        {/* Floating Action Button (FAB) */}
        {products.length > 0 && (
          <Pressable
            style={({ pressed }) => [styles.fab, pressed && styles.pressedFab]}
            onPress={() => router.push('/(tabs)/estoque/novo')}
          >
            <Plus color={theme.colors.onPrimary} size={22} />
            <Text style={styles.fabText}>Novo Produto</Text>
          </Pressable>
        )}

        <CallSupplierModal
          visible={!!callModalProduct}
          productId={callModalProduct?.id ?? null}
          productName={callModalProduct?.name}
          onClose={() => setCallModalProduct(null)}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 8,
  },
  textTitle: {
    ...theme.typography.headlineMd,
    color: theme.colors.onBackground,
    fontSize: 22,
    fontWeight: '700',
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
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 20,
    alignItems: 'center',
  },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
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
  cardLowStock: {
    borderColor: theme.colors.primaryContainer,
    backgroundColor: theme.colors.surfaceContainerLowest,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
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
    justifyContent: 'center',
    alignItems: 'center',
  },
  cardInfo: {
    flex: 1,
    marginLeft: 12,
  },
  cardTopLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 2,
  },
  productName: {
    ...theme.typography.headlineMd,
    color: theme.colors.onBackground,
    fontSize: 16,
    fontWeight: '600',
    flex: 1,
    marginRight: 8,
  },
  priceText: {
    ...theme.typography.labelBold,
    color: theme.colors.primary,
    fontSize: 15,
  },
  financialDetailsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  costText: {
    fontSize: 12,
    color: theme.colors.onSurfaceVariant,
  },
  profitBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(46, 125, 50, 0.12)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    gap: 3,
  },
  profitText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#2e7d32',
  },
  noCostTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  noCostText: {
    color: theme.colors.tertiary,
    fontSize: 11,
    fontWeight: '500',
  },
  stockBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  statusTag: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: theme.rounded.full,
    gap: 4,
  },
  statusTagOk: {
    backgroundColor: 'rgba(46, 125, 50, 0.12)',
  },
  statusDotOk: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#2e7d32',
  },
  statusTextOk: {
    ...theme.typography.labelBold,
    color: '#2e7d32',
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
    fontWeight: '500',
  },
  callSupplierBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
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
    alignItems: 'center',
    paddingHorizontal: 20,
    gap: 12,
  },
  emptyIconCircle: {
    width: 64,
    height: 64,
    borderRadius: theme.rounded.full,
    backgroundColor: theme.colors.surfaceContainerLow,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 4,
  },
  emptyTitle: {
    ...theme.typography.headlineMd,
    color: theme.colors.onBackground,
    fontSize: 18,
    textAlign: 'center',
  },
  emptySubtext: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
    textAlign: 'center',
    fontSize: 14,
  },
  emptyCta: {
    height: 48,
    backgroundColor: theme.colors.primary,
    borderRadius: theme.rounded.full,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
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
    position: 'absolute',
    bottom: 24,
    right: 20,
    height: 52,
    paddingHorizontal: 20,
    borderRadius: theme.rounded.full,
    backgroundColor: theme.colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    elevation: 4,
    shadowColor: '#000',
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
    alignItems: 'center',
    paddingVertical: 40,
    paddingHorizontal: 20,
    gap: 12,
  },
  noResultsText: {
    color: theme.colors.onSurfaceVariant,
    fontSize: 14,
    textAlign: 'center',
  },
  createProductBtn: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    backgroundColor: theme.colors.surfaceContainerLow,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 16,
  },
  createProductBtnText: {
    color: theme.colors.primary,
    fontSize: 13,
    fontWeight: '600',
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
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.errorContainer ?? 'rgba(228, 87, 46, 0.12)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    gap: 3,
  },
  lossText: {
    fontSize: 11,
    fontWeight: '700',
    color: theme.colors.error,
  },
});