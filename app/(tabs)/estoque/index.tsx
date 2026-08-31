import { theme } from '@/src/constants/theme'; // Ajuste a importação conforme o projeto
import { router, useFocusEffect } from 'expo-router';
import {
  AlertTriangle,
  Package,
  Phone,
  Plus,
  Search,
  X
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

import { CallSupplierModal } from '@/src/components/CallSupplierModal';
import { Skeleton } from '@/src/components/Skeleton';
import { SkeletonList } from '@/src/components/SkeletonList';
import { VoiceInputButton } from '@/src/components/VoiceInputButton';
import { db } from '@/src/db/client';
import { getAllCategories } from '@/src/repositories/product-category.repository';
import { ProductRepository } from '@/src/repositories/product.repository';

type ProductWithStock = {
  id: string;
  name: string;
  unit: string;
  salePrice: number;
  costPrice: number | null;
  stock: number;
  photoUri: string | null;
  categoryId: string | null;
  // categoryName: string;
};

type Category = { id: string; name: string };

const LOW_STOCK_THRESHOLD = 5;

const productRepo = new ProductRepository(db)

export default function Estoque() {
  const [products, setProducts] = useState<ProductWithStock[]>([]);
  const [search, setSearch] = useState('');
  const [callModalProduct, setCallModalProduct] = useState<ProductWithStock | null>(null);
  const [loading, setLoading] = useState(true);

  const [categories, setCategories] = useState<Category[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string | 'todos'>('todos');

  useFocusEffect(
    useCallback(() => {
      const allProducts = productRepo.findAllWithStockAndCategory().then(setProducts)
      // getProductsWithStock(db).then(setProducts);
      getAllCategories().then(setCategories);
      setLoading(false);
    }, [])
  );

  const filtered = products.filter((p) => {
    const matchesSearch = p.name.toLowerCase().includes(search.toLowerCase().trim());
    const matchesCategory = selectedCategory === 'todos' || p.categoryId === selectedCategory;
    return matchesSearch && matchesCategory;
  });

  if (loading) {
    return (
      <View style={styles.container}>
        <View style={styles.header}>
          <Skeleton width="100%" height={44} borderRadius={12} />
        </View>
        <SkeletonList count={6} />
      </View>
    );
  }

  if (!loading && products.length === 0) {
    return (
      <View style={styles.empty}>
        <View style={styles.emptyIconCircle}>
          <Package color={theme.colors.outline} size={36} />
        </View>
        <Text style={styles.emptyTitle}>Ainda não tens produtos</Text>
        <Text style={styles.emptySubtext}>Cadastra os teus produtos para gerir o stock.</Text>
        <Pressable
          style={styles.emptyCta}
          onPress={() => router.push('/(tabs)/estoque/novo')}
        >
          <Plus color={theme.colors.onPrimary} size={20} />
          <Text style={styles.emptyCtaText}>Adicionar Primeiro Produto</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* 1. Header com Campo de Pesquisa */}

      <View style={styles.headerTitle}>
        <Text style={styles.textTitle}>Estoque</Text>
      </View>

      <View style={styles.header}>
        <View style={styles.searchBox}>
          <Search color={theme.colors.outline} size={20} />
          <TextInput
            style={styles.searchInput}
            placeholder="Procurar produto..."
            placeholderTextColor={theme.colors.outline}
            value={search}
            onChangeText={setSearch}
          />
          {search.length > 0 && (
            <Pressable onPress={() => setSearch('')} hitSlop={8}>
              <X size={18} color={theme.colors.outline} />
            </Pressable>
          )}
        </View>
        <VoiceInputButton onResult={setSearch} size={44} />
      </View>

      {/* 2. Filtro de Categorias Horizontal */}
      <View style={styles.categoriesWrapper}>
        <ScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categoriesList}>
          <Pressable style={[styles.categoryChip, selectedCategory === 'todos' && styles.categoryChipActive]} onPress={() => setSelectedCategory('todos')}>
            <Text style={[styles.categoryText, selectedCategory === 'todos' && styles.categoryTextActive]}>Todos</Text>
          </Pressable>
          {categories.map((cat) => (
            <Pressable key={cat.id} style={[styles.categoryChip, selectedCategory === cat.id && styles.categoryChipActive]} onPress={() => setSelectedCategory(cat.id)}>
              <Text style={[styles.categoryText, selectedCategory === cat.id && styles.categoryTextActive]}>{cat.name}</Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>

      {/* 3. Lista de Cartões de Produto */}
      <FlatList
        keyboardShouldPersistTaps="handled"
        data={filtered}
        keyExtractor={(item) => item.id}
        removeClippedSubviews={true}
        maxToRenderPerBatch={10}
        windowSize={5}
        initialNumToRender={8}
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          search.length > 0 ? (
            // Já existem produtos, mas a busca não encontrou nada
            <View style={styles.noResults}>
              <Text style={styles.noResultsText}>Nenhum produto encontrado para "{search}"</Text>
              <Pressable style={styles.createProductBtn} onPress={() => router.push({ pathname: '/(tabs)/estoque/novo', params: { prefillName: search } })}>
                <Plus size={16} color={theme.colors.primary} />
                <Text style={styles.createProductBtnText}>Cadastrar "{search}" como novo produto</Text>
              </Pressable>
            </View>
          ) : null
        }
        renderItem={({ item }) => {
          const isLowStock = item.stock <= LOW_STOCK_THRESHOLD;

          return (
            <Pressable
              style={[styles.card, isLowStock && styles.cardLowStock]}
              onPress={() => router.push(`/(tabs)/estoque/produto/${item.id}`)}
            >
              <View style={styles.cardHeader}>
                {/* Imagem do Produto */}
                {item.photoUri ? (
                  <Image source={{ uri: item.photoUri }} style={styles.thumb} />
                ) : (
                  <View style={styles.thumbPlaceholder}>
                    <Package color={theme.colors.outline} size={24} />
                  </View>
                )}

                {/* Detalhes do Produto */}
                <View style={styles.cardInfo}>
                  <Text style={styles.productName} numberOfLines={1}>
                    {item.name}
                  </Text>

                  {item.costPrice === null && (
                    <Text style={styles.noCostBadge}>Custo por definir</Text>
                  )}

                  {/* Status do Stock */}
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
                      Qtd: {item.stock} {item.unit}
                    </Text>
                  </View>
                </View>
              </View>

              {/* Botão de Ligar ao Fornecedor se o Stock estiver baixo */}
              {isLowStock && (
                <Pressable
                  style={styles.callSupplierBtn}
                  onPress={() => setCallModalProduct(item)}
                >
                  <Phone size={18} color={theme.colors.onSurface} />
                  <Text style={styles.callSupplierText}>Ligar ao Fornecedor</Text>
                </Pressable>
              )}
            </Pressable>
          );
        }}
      />

      {/* 4. Botão Flutuante (FAB) Fat-Finger: Entrada de Stock */}
      <Pressable
        style={styles.fab}
        onPress={() => router.push('/(tabs)/estoque/novo')}
      >
        <Plus color={theme.colors.onPrimary} size={22} />
        <Text style={styles.fabText}>Novo Produto</Text>
      </Pressable>

      {/* Modal de Chamada de Fornecedor */}
      <CallSupplierModal
        visible={!!callModalProduct}
        productId={callModalProduct?.id ?? null}
        productName={callModalProduct?.name}
        onClose={() => setCallModalProduct(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  headerTitle: { flexDirection: 'row', gap: 10, paddingHorizontal: 20, paddingTop: 40, alignItems: 'center' },
  header: { flexDirection: 'row', gap: 10, paddingHorizontal: 20, alignItems: 'center' },
  searchBox: { flex: 1, flexDirection: 'row', alignItems: 'center', backgroundColor: theme.colors.surfaceContainerLow, borderRadius: 12, paddingHorizontal: 14 },
  searchInput: {
    flex: 1,
    ...theme.typography.bodyMd,
    color: theme.colors.onBackground,
  },
  categoriesWrapper: {
    marginVertical: theme.spacing.stackMd,
  },
  categoriesList: {
    paddingHorizontal: theme.spacing.marginMobile,
    gap: theme.spacing.stackSm,
  },
  categoryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: theme.spacing.stackLg,
    paddingVertical: 10,
    borderRadius: theme.rounded.full,
    backgroundColor: theme.colors.surfaceContainerLow,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
    gap: theme.spacing.stackSm,
  },
  categoryChipActive: {
    backgroundColor: theme.colors.primaryContainer,
    borderColor: theme.colors.primary,
  },
  categoryText: {
    ...theme.typography.labelBold,
    color: theme.colors.onSurfaceVariant,
  },
  categoryTextActive: {
    color: theme.colors.onPrimaryContainer,
  },
  list: {
    paddingHorizontal: theme.spacing.marginMobile,
    paddingBottom: 120, // Espaço seguro para o FAB no rodapé
  },
  card: {
    backgroundColor: theme.colors.surfaceContainerLowest,
    borderRadius: theme.rounded.md,
    padding: theme.spacing.stackMd,
    marginBottom: theme.spacing.stackMd,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
  },
  cardLowStock: {
    borderColor: theme.colors.primaryContainer,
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
    marginLeft: theme.spacing.stackMd,
  },
  productName: {
    ...theme.typography.headlineMd,
    color: theme.colors.onBackground,
    fontSize: 18,
    marginBottom: 6,
  },
  stockBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.stackSm,
  },
  statusTag: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: theme.rounded.full,
    gap: 4,
  },
  statusTagOk: {
    backgroundColor: 'rgba(46, 125, 50, 0.15)',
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
    fontSize: 12,
  },
  statusTagLow: {
    backgroundColor: theme.colors.primaryFixed,
  },
  statusTextLow: {
    ...theme.typography.labelBold,
    color: theme.colors.primary,
    fontSize: 12,
  },
  stockQuantity: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
    fontSize: 14,
  },
  callSupplierBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.surfaceContainer,
    borderRadius: theme.rounded.default,
    height: 44,
    marginTop: theme.spacing.stackMd,
    gap: theme.spacing.stackSm,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
  },
  callSupplierText: {
    ...theme.typography.labelBold,
    color: theme.colors.onBackground,
  },
  empty: {
    flex: 1,
    backgroundColor: theme.colors.background,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: theme.spacing.marginMobile,
    gap: theme.spacing.stackSm,
  },
  emptyIconCircle: {
    width: 64,
    height: 64,
    borderRadius: theme.rounded.full,
    backgroundColor: theme.colors.surfaceContainerLow,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: theme.spacing.stackSm,
  },
  emptyTitle: {
    ...theme.typography.headlineMd,
    color: theme.colors.onBackground,
  },
  emptySubtext: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
    textAlign: 'center',
    marginBottom: theme.spacing.stackMd,
  },
  emptyCta: {
    height: 56,
    backgroundColor: theme.colors.primary,
    borderRadius: theme.rounded.full,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: theme.spacing.stackLg,
    gap: theme.spacing.stackSm,
  },
  emptyCtaText: {
    ...theme.typography.mobileAction,
    color: theme.colors.onPrimary,
  },
  fab: {
    position: 'absolute',
    bottom: theme.spacing.stackLg,
    right: theme.spacing.marginMobile,
    height: 56,
    paddingHorizontal: theme.spacing.stackLg,
    borderRadius: theme.rounded.full,
    backgroundColor: theme.colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacing.stackSm,
    elevation: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 5,
  },
  fabText: {
    ...theme.typography.mobileAction,
    color: theme.colors.onPrimary,
    fontSize: 16,
  },
  textTitle: {
    color: theme.colors.onBackground,
    fontSize: 22,
    fontWeight: '700',
    paddingBottom: 12,
  },
  noCostBadge: { color: theme.colors.tertiary, fontSize: 11, fontWeight: '600', marginTop: 2 },
  noResults: {
    alignItems: 'center',
    paddingVertical: 32,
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
    paddingVertical: 12,
    paddingHorizontal: 18,
  },
  createProductBtnText: {
    color: theme.colors.primary,
    fontSize: 13,
    fontWeight: '600',
  },
});