import { PurchaseModal, PurchaseTarget } from '@/src/components/PurchaseModal';
import { theme } from '@/src/constants/theme';
import { getUnitSuffix } from '@/src/constants/unit-labels';
import { db } from '@/src/db/client';
import { InventoryRepository } from '@/src/repositories/inventory.repository';
import { ProductRelationsRepository } from '@/src/repositories/product-relations.repository';
import { ProductRepository } from '@/src/repositories/product.repository';
import { router, useFocusEffect } from 'expo-router';
import { Plus } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

const productRepo = new ProductRepository(db);
const relationsRepo = new ProductRelationsRepository(db);
const inventoryRepo = new InventoryRepository(db);

type Row = {
  id: string;
  name: string;
  unit: string;
  stock: number;
  trackStock: boolean;
  costPrice: number | null;
  salePrice: number;
  purchaseLabel: string | null;
  purchaseFactor: number;
  usedBy: string[];
  low: boolean;
};

/**
 * Insumos (matéria-prima partilhada) e complementos (muamba, sal) dentro do Estoque.
 * Insumo: custo médio, onde é usado e "Comprei". Complemento: preço e a que produtos está ligado.
 */
export function SuppliesList({ kind, search }: { kind: 'insumo' | 'complemento'; search: string }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [buying, setBuying] = useState<PurchaseTarget | null>(null);

  const load = useCallback(async () => {
    const [all, lowList] = await Promise.all([productRepo.findAllWithStockAndCategory(), inventoryRepo.getProductsNeedingRestock()]);
    const lowIds = new Set(lowList.map((l) => l.id));
    const list = all.filter((p) => p.kind === kind);
    const withUse = await Promise.all(
      list.map(async (p) => {
        const users = kind === 'insumo' ? await relationsRepo.getProductsUsingIngredient(p.id) : await relationsRepo.getProductsUsingAddon(p.id);
        return {
          id: p.id,
          name: p.name,
          unit: p.unit,
          stock: p.stock,
          trackStock: p.trackStock,
          costPrice: p.costPrice,
          salePrice: p.salePrice,
          purchaseLabel: p.purchaseLabel,
          purchaseFactor: p.purchaseFactor,
          usedBy: users.map((u: any) => (u.groupName ? `${u.groupName} ${u.name}` : u.name)),
          low: p.trackStock && (p.stock <= 0 || lowIds.has(p.id)),
        } as Row;
      })
    );
    setRows(withUse.sort((a, b) => a.name.localeCompare(b.name, 'pt')));
  }, [kind]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const q = search.trim().toLowerCase();
  const data = rows.filter((r) => q === '' || r.name.toLowerCase().includes(q));
  const label = kind === 'insumo' ? 'insumo' : 'complemento';

  return (
    <View style={{ flex: 1 }}>
      <FlatList
        data={data}
        keyExtractor={(r) => r.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 16, gap: 10 }}
        ListHeaderComponent={
          <View style={{ gap: 10 }}>
            <Text style={styles.hint}>
              {kind === 'insumo'
                ? 'Matéria-prima que gastas para fazer produtos (farinha, óleo, milho). Não se vende. O custo médio vem das compras.'
                : 'Coisas que só se vendem junto de um produto (muamba paga, sal grátis). Escolhes a que produtos pertencem na ficha do produto.'}
            </Text>
            <Pressable style={styles.newBtn} onPress={() => router.push({ pathname: '/(tabs)/estoque/insumo-novo', params: { kind } })}>
              <Plus size={18} color={theme.colors.onPrimary} />
              <Text style={styles.newBtnText}>Novo {label}</Text>
            </Pressable>
          </View>
        }
        ListEmptyComponent={<Text style={styles.hint}>Ainda não há {kind === 'insumo' ? 'insumos' : 'complementos'}.</Text>}
        renderItem={({ item }) => (
          <View style={styles.card}>
            <Pressable
              style={styles.main}
              onPress={() => router.push({ pathname: '/(tabs)/estoque/produto/[id]', params: { id: item.id } })}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.name}>{item.name}</Text>
                {kind === 'insumo' ? (
                  <Text style={styles.sub}>
                    Custo médio: {item.costPrice ? `${Math.round(item.costPrice).toLocaleString('pt-AO')} Kz/${getUnitSuffix(item.unit, 1)}` : '—'}
                    {item.usedBy.length > 0 ? ` · usado em ${item.usedBy.slice(0, 2).join(', ')}${item.usedBy.length > 2 ? ` +${item.usedBy.length - 2}` : ''}` : ' · ainda não usado'}
                  </Text>
                ) : (
                  <Text style={styles.sub}>
                    {item.salePrice > 0 ? `${item.salePrice.toLocaleString('pt-AO')} Kz` : 'Grátis'}
                    {item.usedBy.length > 0 ? ` · com ${item.usedBy.slice(0, 2).join(', ')}${item.usedBy.length > 2 ? ` +${item.usedBy.length - 2}` : ''}` : ' · não ligado a nenhum produto'}
                  </Text>
                )}
              </View>
              {item.trackStock && <Text style={[styles.stock, item.low && { color: theme.colors.error }]}>{item.stock} {getUnitSuffix(item.unit, item.stock)}</Text>}
            </Pressable>
            {item.trackStock && (
              <Pressable
                style={[styles.buy, item.low && styles.buyLow]}
                onPress={() => setBuying({ id: item.id, name: item.name, unit: item.unit, purchaseLabel: item.purchaseLabel, purchaseFactor: item.purchaseFactor })}
              >
                <Text style={[styles.buyText, item.low && { color: theme.colors.onPrimary }]}>{item.low ? (item.stock <= 0 ? 'Acabou · Comprei' : 'A acabar · Comprei') : 'Comprei'}</Text>
              </Pressable>
            )}
          </View>
        )}
      />
      <PurchaseModal target={buying} onClose={() => setBuying(null)} onDone={() => { setBuying(null); load(); }} />
    </View>
  );
}

const styles = StyleSheet.create({
  hint: { fontSize: 12, color: theme.colors.onSurfaceVariant },
  newBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 48, borderRadius: 14, backgroundColor: theme.colors.primary },
  newBtnText: { color: theme.colors.onPrimary, fontWeight: '800', fontSize: 15 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: theme.colors.surfaceContainerLowest, borderRadius: 16, padding: 14, borderWidth: 1, borderColor: theme.colors.outlineVariant },
  main: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  name: { fontSize: 15, fontWeight: '700', color: theme.colors.onSurface },
  sub: { fontSize: 12, color: theme.colors.onSurfaceVariant, marginTop: 2 },
  stock: { fontSize: 14, fontWeight: '800', color: theme.colors.onSurface },
  buy: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, backgroundColor: theme.colors.surfaceContainerLow },
  buyLow: { backgroundColor: theme.colors.primary },
  buyText: { fontWeight: '700', fontSize: 12, color: theme.colors.primary },
});
