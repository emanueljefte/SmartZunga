import { COLORS } from '@/src/constants/colors';
import { db } from '@/src/db/client';
import { InvoiceRepository } from '@/src/repositories/invoice.repository';
import { router, useFocusEffect } from 'expo-router';
import { FileText, Plus } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

const invoiceRepo = new InvoiceRepository(db);

type InvoiceRow = { id: string; number: number; total: number; createdAt: Date; status: string };

export default function FaturasList() {
  const [invoices, setInvoices] = useState<InvoiceRow[]>([]);

  useFocusEffect(
    useCallback(() => {
      invoiceRepo.findAll().then(setInvoices);
    }, [])
  );

  if (invoices.length === 0) {
    return (
      <View style={styles.empty}>
        <FileText color={COLORS.textMuted} size={40} />
        <Text style={styles.emptyText}>Ainda não emitiste nenhuma fatura</Text>
        <Pressable style={styles.emptyCta} onPress={() => router.push('/(tabs)/faturas/novo')}>
          <Text style={styles.emptyCtaText}>Criar primeira fatura</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.containerHead}>
      <Text style={styles.textTitle}>Faturas</Text>
      <FlatList
        style={styles.container}
        contentContainerStyle={styles.content}
        data={invoices}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <Pressable style={styles.row} onPress={() => router.push(`/(tabs)/faturas/${item.id}`)}>
            <View>
              <Text style={styles.rowNumber}>Fatura #{item.number}</Text>
              <Text style={styles.rowDate}>
                {new Date(item.createdAt).toLocaleDateString('pt-AO', { day: '2-digit', month: 'short' })}
              </Text>
            </View>
            <Text style={styles.rowTotal}>{item.total.toLocaleString('pt-AO')} Kz</Text>
          </Pressable>
        )}
      />
      <Pressable style={styles.fab} onPress={() => router.push('/(tabs)/faturas/novo')}>
        <Plus color="#FFFFFF" size={24} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  containerHead: { flex: 1, backgroundColor: COLORS.background, padding: 20,},
  container: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: 20, paddingTop: 30, gap: 10 },
  empty: { flex: 1, backgroundColor: COLORS.background, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 },
  textTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: '#FFFFFF',
  },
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
  rowNumber: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
  rowDate: { color: '#8A8A8A', fontSize: 13, marginTop: 2 },
  rowTotal: { color: COLORS.primary, fontSize: 16, fontWeight: '700' },
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 24,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
  },
});