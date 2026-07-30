import { ScreenHeader } from '@/src/components/ScreenHeader';
import { COLORS } from '@/src/constants/colors';
import { db } from '@/src/db/client';
import { InvoiceRepository } from '@/src/repositories/invoice.repository';
import { router, useFocusEffect } from 'expo-router';
import { BookOpen } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

const invoiceRepo = new InvoiceRepository(db);

type Debt = { customerId: string; customerName: string; customerPhone: string | null; totalOwed: number; invoiceCount: number };

export default function Caderneta() {
  const [debts, setDebts] = useState<Debt[]>([]);

  useFocusEffect(
    useCallback(() => {
      invoiceRepo.getDebtsByCustomer().then(setDebts as any);
    }, [])
  );

  const totalGeral = debts.reduce((sum, d) => sum + d.totalOwed, 0);

  return (
    <View style={styles.container}>
      <ScreenHeader title="Caderneta" />

      <View style={styles.summaryCard}>
        <Text style={styles.summaryLabel}>Total a receber</Text>
        <Text style={styles.summaryValue}>{totalGeral.toLocaleString('pt-AO')} Kz</Text>
        <Text style={styles.summaryMeta}>{debts.length} {debts.length === 1 ? 'pessoa' : 'pessoas'}</Text>
      </View>

      {debts.length === 0 ? (
        <View style={styles.empty}>
          <BookOpen color={COLORS.textMuted} size={40} />
          <Text style={styles.emptyText}>Ninguém te deve nada agora 🎉</Text>
        </View>
      ) : (
        <FlatList
          data={debts}
          keyExtractor={(item) => item.customerId}
          contentContainerStyle={styles.list}
          renderItem={({ item }) => (
            <Pressable
              style={styles.row}
              onPress={() => router.push(`/(tabs)/mais/caderneta/${item.customerId}`)}
            >
              <View style={styles.rowInfo}>
                <Text style={styles.rowName}>{item.customerName}</Text>
                <Text style={styles.rowMeta}>{item.invoiceCount} {item.invoiceCount === 1 ? 'fatura' : 'faturas'}</Text>
              </View>
              <Text style={styles.rowAmount}>{item.totalOwed.toLocaleString('pt-AO')} Kz</Text>
            </Pressable>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  summaryCard: { backgroundColor: COLORS.surface, borderRadius: 16, padding: 20, marginHorizontal: 20 },
  summaryLabel: { color: COLORS.textMuted, fontSize: 13 },
  summaryValue: { color: COLORS.accent, fontSize: 32, fontWeight: '700', marginTop: 4 },
  summaryMeta: { color: COLORS.textMuted, fontSize: 13, marginTop: 4 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  emptyText: { color: COLORS.textMuted, fontSize: 15 },
  list: { padding: 20, gap: 10 },
  row: { backgroundColor: COLORS.surface, borderRadius: 12, padding: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  rowInfo: {},
  rowName: { color: '#FFFFFF', fontSize: 15, fontWeight: '500' },
  rowMeta: { color: COLORS.textMuted, fontSize: 13, marginTop: 2 },
  rowAmount: { color: COLORS.accent, fontSize: 16, fontWeight: '700' },
});