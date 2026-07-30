import { CallSupplierModal } from '@/src/components/CallSupplierModal';
import { COLORS } from '@/src/constants/colors';
import { db } from '@/src/db/client';
import { getLastInvoiceItems, getTodaySummary, getTotalReceivable } from '@/src/repositories/dashboard.repository';
import { InventoryRepository } from '@/src/repositories/inventory.repository';
import { router, useFocusEffect } from 'expo-router';
import { BookOpen, Phone, Plus, RotateCcw } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

type RestockAlert = { id: string; name: string; unit: string; currentStock: number; daysLeft: number };

const inventoryRepo = new InventoryRepository(db);

export default function Home() {
  const [summary, setSummary] = useState({ totalSold: 0, invoiceCount: 0 });
  const [refreshing, setRefreshing] = useState(false);
  const [callModalProduct, setCallModalProduct] = useState<RestockAlert | null>(null);
  const [receivable, setReceivable] = useState(0);
  const [lastSale, setLastSale] = useState<{ invoiceId: string; items: any[] } | null>(null);
  const [restockAlerts, setRestockAlerts] = useState<RestockAlert[]>([]);


  // useFocusEffect, não useEffect: dashboard tem de atualizar sempre
  // que a utilizadora volta do ecrã de Nova Fatura, sem precisar puxar manualmente.
  useFocusEffect(
    useCallback(() => {
      load();
    }, [])
  );


  async function load() {
    const [s, restock, rec] = await Promise.all([getTodaySummary(), inventoryRepo.getProductsNeedingRestock(), getTotalReceivable()]);
    const last = await getLastInvoiceItems();
    setSummary(s);
    setRestockAlerts(restock);
    setReceivable(rec);
    setLastSale(last);
  }

  function handleRepeatSale() {
    if (!lastSale) return;
    router.push({
      pathname: '/(tabs)/faturas/novo',
      params: { repeatFrom: lastSale.invoiceId },
    });
  }


  async function onRefresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.primary} />}
    >
      <Text style={styles.greeting}>Hoje</Text>

      <View style={styles.summaryCard}>
        <Text style={styles.summaryLabel}>Vendido hoje</Text>
        <Text style={styles.summaryValue}>{summary.totalSold.toLocaleString('pt-AO')} Kz</Text>
        <Text style={styles.summaryMeta}>
          {summary.invoiceCount} {summary.invoiceCount === 1 ? 'fatura' : 'faturas'}
        </Text>
      </View>

      {receivable > 0 && (
        <Pressable style={styles.receivableCard} onPress={() => router.push('/(tabs)/mais/caderneta')}>
          <BookOpen color={COLORS.accent} size={20} />
          <View style={styles.receivableInfo}>
            <Text style={styles.receivableLabel}>Tens a receber</Text>
            <Text style={styles.receivableValue}>{receivable.toLocaleString('pt-AO')} Kz</Text>
          </View>
        </Pressable>
      )}

      <Pressable style={styles.cta} onPress={() => router.push('/(tabs)/faturas/novo')}>
        <Plus color="#FFFFFF" size={20} />
        <Text style={styles.ctaText}>Nova Fatura</Text>
      </Pressable>
      {lastSale && lastSale.items.length > 0 && (
        <Pressable style={styles.repeatBtn} onPress={handleRepeatSale}>
          <RotateCcw color={COLORS.primary} size={16} />
          <Text style={styles.repeatBtnText}>Repetir última venda</Text>
        </Pressable>
      )}

      {restockAlerts.map((item) => (
        <View key={item.id} style={styles.alertItem}>
          <Pressable style={styles.alertItemInfo} onPress={() => router.push(`/(tabs)/estoque/produto/${item.id}`)}>
            <Text style={styles.alertItemName}>{item.name}</Text>
            <Text style={styles.alertItemStock}>
              {item.daysLeft < 1 ? 'Acaba hoje ou amanhã' : `Acaba em ~${Math.round(item.daysLeft)} dias`}
            </Text>
          </Pressable>
          <Pressable style={styles.callIconBtn} onPress={() => setCallModalProduct(item)} hitSlop={8}>
            <Phone color={COLORS.primary} size={18} />
          </Pressable>
        </View>
      ))}

      <CallSupplierModal
        visible={!!callModalProduct}
        productId={callModalProduct?.id ?? null}
        productName={callModalProduct?.name}
        onClose={() => setCallModalProduct(null)}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  content: {
    padding: 20,
    paddingTop: 60,
    gap: 16,
  },
  greeting: {
    fontSize: 22,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  summaryCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 20,
  },
  summaryLabel: {
    fontSize: 14,
    color: '#8A8A8A',
  },
  summaryValue: {
    fontSize: 32,
    fontWeight: '700',
    color: '#FFFFFF',
    marginTop: 4,
  },
  summaryMeta: {
    fontSize: 13,
    color: '#8A8A8A',
    marginTop: 4,
  },
  cta: {
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    paddingVertical: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  ctaText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  alertSection: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 16,
    gap: 4,
  },
  alertHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  alertTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  alertItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.background,
  },
  alertItemInfo: { flex: 1 },
  callIconBtn: { width: 32, height: 32, borderRadius: 16, backgroundColor: COLORS.background, alignItems: 'center', justifyContent: 'center', marginLeft: 8 },
  alertItemName: {
    color: '#FFFFFF',
    fontSize: 14,
  },
  alertItemStock: {
    color: COLORS.danger,
    fontSize: 14,
    fontWeight: '600',
  },
  receivableCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.accent,
  },
  receivableInfo: {},
  receivableLabel: { color: COLORS.textMuted, fontSize: 13 },
  receivableValue: { color: COLORS.accent, fontSize: 20, fontWeight: '700', marginTop: 2 },
  repeatBtn: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: COLORS.primary,
  },
  repeatBtnText: { color: COLORS.primary, fontSize: 14, fontWeight: '600' },
});