import { ScreenHeader } from '@/src/components/ScreenHeader';
import { COLORS } from '@/src/constants/colors';
import { db } from '@/src/db/client';
import { InvoiceRepository } from '@/src/repositories/invoice.repository';
import { getSettingValue } from '@/src/repositories/settings.repository';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Home, Share2 } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';

const invoiceRepo = new InvoiceRepository(db);

type InvoiceItem = { id: string; productName: string; quantity: number; unitPrice: number; subtotal: number };
type InvoiceDetail = {
  id: string;
  number: number;
  total: number;
  createdAt: Date;
  status: string;
  items: InvoiceItem[];
  paymentStatus: 'pago' | 'caderneta' | 'parcial';
  paidAmount: number;
};

export default function FaturaDetalhe() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [invoice, setInvoice] = useState<InvoiceDetail | null>(null);
  const [businessName, setBusinessName] = useState('');

  useFocusEffect(
    useCallback(() => {
      invoiceRepo.findWithItems(id).then(setInvoice);
      getSettingValue('business_name').then((v) => setBusinessName(v ?? ''));
    }, [id])
  );

  if (!invoice) return null;

  async function handleShare() {
    const lines = invoice?.items
      .map((i) => `${i.quantity}x ${i.productName} — ${i.subtotal.toLocaleString('pt-AO')} Kz`)
      .join('\n');

    await Share.share({
      message:
        `${businessName || 'Fatura'}\n` +
        `Fatura #${invoice?.number}\n\n` +
        `${lines}\n\n` +
        `Total: ${invoice?.total.toLocaleString('pt-AO')} Kz`,
    });
  }

  return (
    <View style={styles.container}>
      <ScreenHeader title={`Fatura #${invoice.number}`} />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.receipt}>
          <Text style={styles.businessName}>{businessName || 'Fatura'}</Text>
          <Text style={styles.invoiceNumber}>Fatura #{invoice.number}</Text>
          <Text style={styles.date}>
            {new Date(invoice.createdAt).toLocaleDateString('pt-AO', {
              day: '2-digit',
              month: 'long',
              year: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
            })}
          </Text>

            {invoice.paymentStatus !== 'pago' && (
  <View style={styles.statusBadge}>
    <Text style={styles.statusBadgeText}>
      {invoice.paymentStatus === 'caderneta' ? 'Em caderneta' : 'Pagamento parcial'}
      {invoice.paymentStatus === 'parcial' && ` — falta ${(invoice.total - invoice.paidAmount).toLocaleString('pt-AO')} Kz`}
    </Text>
  </View>
)}

          <View style={styles.divider} />

          {invoice.items.map((item) => (
            <View key={item.id} style={styles.itemRow}>
              <View style={styles.itemInfo}>
                <Text style={styles.itemName}>{item.productName}</Text>
                <Text style={styles.itemMeta}>
                  {item.quantity} x {item.unitPrice.toLocaleString('pt-AO')} Kz
                </Text>
              </View>
              <Text style={styles.itemSubtotal}>{item.subtotal.toLocaleString('pt-AO')} Kz</Text>
            </View>
          ))}

          <View style={styles.divider} />

          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>Total</Text>
            <Text style={styles.totalValue}>{invoice.total.toLocaleString('pt-AO')} Kz</Text>
          </View>
        </View>
      </ScrollView>

      <View style={styles.footer}>
        <Pressable style={styles.secondaryBtn} onPress={() => router.replace('/(tabs)')}>
          <Home color="#FFFFFF" size={18} />
          <Text style={styles.secondaryBtnText}>Início</Text>
        </Pressable>

        <Pressable style={styles.primaryBtn} onPress={handleShare}>
          <Share2 color="#FFFFFF" size={18} />
          <Text style={styles.primaryBtnText}>Partilhar</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: 20 },
  receipt: { backgroundColor: COLORS.surface, borderRadius: 16, padding: 20 },
  businessName: { color: '#FFFFFF', fontSize: 18, fontWeight: '700' },
  invoiceNumber: { color: COLORS.primary, fontSize: 15, fontWeight: '600', marginTop: 4 },
  date: { color: '#8A8A8A', fontSize: 13, marginTop: 2 },
  divider: { height: 1, backgroundColor: COLORS.background, marginVertical: 16 },
  itemRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 12 },
  itemInfo: { flex: 1 },
  itemName: { color: '#FFFFFF', fontSize: 14, fontWeight: '500' },
  itemMeta: { color: '#8A8A8A', fontSize: 12, marginTop: 2 },
  itemSubtotal: { color: '#FFFFFF', fontSize: 14, fontWeight: '600' },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  totalLabel: { color: '#8A8A8A', fontSize: 15 },
  totalValue: { color: '#FFFFFF', fontSize: 24, fontWeight: '700' },
  footer: {
    flexDirection: 'row',
    gap: 12,
    padding: 20,
    borderTopWidth: 1,
    borderTopColor: COLORS.surface,
  },
  secondaryBtn: {
    flex: 1,
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    paddingVertical: 14,
  },
  secondaryBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
  primaryBtn: {
    flex: 1,
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    paddingVertical: 14,
  },
  primaryBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
  statusBadge: { backgroundColor: COLORS.accent, borderRadius: 8, paddingVertical: 6, paddingHorizontal: 12, alignSelf: 'flex-start', marginTop: 8 },
statusBadgeText: { color: COLORS.background, fontSize: 12, fontWeight: '700' },
});