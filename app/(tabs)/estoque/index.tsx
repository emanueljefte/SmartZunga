import { CallSupplierModal } from '@/src/components/CallSupplierModal';
import { COLORS } from '@/src/constants/colors';
import { db } from '@/src/db/client';
import { getProductsWithStock } from '@/src/repositories/inventory.repository';
import { router, useFocusEffect } from 'expo-router';
import { Package, Phone, Plus, Search } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { FlatList, Image, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

type ProductWithStock = { id: string; name: string; unit: string; salePrice: number; stock: number; photoUri: string | null };

const LOW_STOCK_THRESHOLD = 5;

export default function Estoque() {
  const [products, setProducts] = useState<ProductWithStock[]>([]);
  const [search, setSearch] = useState('');
  const [callModalProduct, setCallModalProduct] = useState<ProductWithStock | null>(null);


  useFocusEffect(
    useCallback(() => {
      getProductsWithStock(db).then(setProducts);
    }, [])
  );

  const filtered = products.filter((p) => p.name.toLowerCase().includes(search.toLowerCase()));

  if (products.length === 0) {
    return (
      <View style={styles.empty}>
        <Package color={COLORS.textMuted} size={40} />
        <Text style={styles.emptyText}>Ainda não tens produtos</Text>
        <Pressable style={styles.emptyCta} onPress={() => router.push('/(tabs)/estoque/novo')}>
          <Text style={styles.emptyCtaText}>Adicionar primeiro produto</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.searchBox}>
          <Search color={COLORS.textMuted} size={18} />
          <TextInput
            style={styles.searchInput}
            placeholder="Procurar produto..."
            placeholderTextColor={COLORS.textMuted}
            value={search}
            onChangeText={setSearch}
          />
        </View>
        <Pressable style={styles.addBtn} onPress={() => router.push('/(tabs)/estoque/novo')}>
          <Plus color="#FFFFFF" size={22} />
        </Pressable>
      </View>

      <FlatList
        data={filtered}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => (
          <View style={styles.row}>
            <Pressable style={styles.rowInfo} onPress={() => router.push(`/(tabs)/estoque/produto/${item.id}`)}>
              {item.photoUri ? (
                <Image source={{ uri: item.photoUri }} style={styles.thumb} />
              ) : (
                <View style={styles.thumbPlaceholder}>
                  <Package color={COLORS.textMuted} size={20} />
                </View>
              )}
              <View style={styles.columnInfo}>
              <Text style={styles.rowName}>{item.name}</Text>
              <Text style={styles.rowPrice}>{item.salePrice.toLocaleString('pt-AO')} Kz</Text>
              </View>
            </Pressable>

            <View style={styles.rowRight}>
              <Text style={[styles.rowStock, item.stock <= LOW_STOCK_THRESHOLD && styles.rowStockLow]}>
                {item.stock} {item.unit}
              </Text>

              {item.stock <= LOW_STOCK_THRESHOLD && (
                <Pressable style={styles.callIconBtn} onPress={() => setCallModalProduct(item)} hitSlop={8}>
                  <Phone color={COLORS.primary} size={16} />
                </Pressable>
              )}
            </View>
          </View>
        )}
      />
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
  container: { flex: 1, backgroundColor: COLORS.background },
  header: { flexDirection: 'row', gap: 10, paddingHorizontal: 20, paddingTop: 60 },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    paddingHorizontal: 14,
    gap: 8,
  },
  searchInput: { flex: 1, color: '#FFFFFF', fontSize: 15, paddingVertical: 12 },
  addBtn: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  list: { padding: 20, gap: 10 },
  empty: { flex: 1, backgroundColor: COLORS.background, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 },
  emptyText: { color: '#8A8A8A', fontSize: 15, textAlign: 'center' },
  emptyCta: { backgroundColor: COLORS.primary, borderRadius: 12, paddingVertical: 14, paddingHorizontal: 24, marginTop: 8 },
  emptyCtaText: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
  row: {
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  rowName: { color: '#FFFFFF', fontSize: 15, fontWeight: '500' },
  rowPrice: { color: '#8A8A8A', fontSize: 13, marginTop: 2 },
  rowStock: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  rowStockLow: { color: COLORS.danger },
  rowInfo: { flex: 1, flexDirection: 'row' },
  columnInfo: { justifyContent: 'center' },
  rowRight: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  callIconBtn: { width: 30, height: 30, borderRadius: 15, backgroundColor: COLORS.background, alignItems: 'center', justifyContent: 'center' },
  thumb: { width: 44, height: 44, borderRadius: 10, marginRight: 12 },
  thumbPlaceholder: { width: 44, height: 44, borderRadius: 10, backgroundColor: COLORS.surfaceAlt, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
});