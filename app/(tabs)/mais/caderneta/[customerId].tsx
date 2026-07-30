import { ScreenHeader } from '@/src/components/ScreenHeader';
import { COLORS } from '@/src/constants/colors';
import { db } from '@/src/db/client';
import { CustomerRepository } from '@/src/repositories/customer.repository';
import { InvoiceRepository } from '@/src/repositories/invoice.repository';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Phone } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { FlatList, Linking, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

const invoiceRepo = new InvoiceRepository(db);
const customerRepo = new CustomerRepository(db);

type Debt = { id: string; number: number; total: number; paidAmount: number; paymentStatus: string; createdAt: Date };
type Customer = { id: string; name: string; phone: string | null };

export default function CadernetaCliente() {
  const { customerId } = useLocalSearchParams<{ customerId: string }>();
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [debts, setDebts] = useState<Debt[]>([]);
  const [payingInvoice, setPayingInvoice] = useState<Debt | null>(null);
  const [amount, setAmount] = useState('');

  useFocusEffect(
    useCallback(() => {
      load();
    }, [customerId])
  );

  async function load() {
    const [c, d] = await Promise.all([
      customerRepo.findById(customerId),
      invoiceRepo.getDebtsForCustomer(customerId),
    ]);
    setCustomer(c);
    setDebts(d);
  }

  async function confirmPayment() {
    const value = Number(amount);
    if (!payingInvoice || value <= 0) return;

    await invoiceRepo.registerPayment(payingInvoice.id, value);
    setAmount('');
    setPayingInvoice(null);
    load();
  }

  if (!customer) return null;

  const totalOwed = debts.reduce((sum, d) => sum + (d.total - d.paidAmount), 0);

  return (
    <View style={styles.container}>
      <ScreenHeader title={customer.name} />

      <View style={styles.summaryCard}>
        <Text style={styles.summaryLabel}>Deve no total</Text>
        <Text style={styles.summaryValue}>{totalOwed.toLocaleString('pt-AO')} Kz</Text>

        {customer.phone && (
          <Pressable style={styles.callBtn} onPress={() => Linking.openURL(`tel:${customer.phone}`)}>
            <Phone color="#FFFFFF" size={16} />
            <Text style={styles.callBtnText}>Ligar</Text>
          </Pressable>
        )}
      </View>

      <FlatList
        data={debts}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => {
          const remaining = item.total - item.paidAmount;
          return (
            <View style={styles.row}>
              <View style={styles.rowInfo}>
                <Text style={styles.rowNumber}>Fatura #{item.number}</Text>
                <Text style={styles.rowMeta}>
                  {item.paidAmount > 0
                    ? `${item.paidAmount.toLocaleString('pt-AO')} de ${item.total.toLocaleString('pt-AO')} Kz pagos`
                    : `${item.total.toLocaleString('pt-AO')} Kz`}
                </Text>
              </View>
              <Pressable style={styles.payBtn} onPress={() => setPayingInvoice(item)}>
                <Text style={styles.payBtnText}>Receber {remaining.toLocaleString('pt-AO')} Kz</Text>
              </Pressable>
            </View>
          );
        }}
      />

      <Modal visible={!!payingInvoice} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>Registar pagamento</Text>
            <Text style={styles.modalSubtitle}>
              Fatura #{payingInvoice?.number} — falta {((payingInvoice?.total ?? 0) - (payingInvoice?.paidAmount ?? 0)).toLocaleString('pt-AO')} Kz
            </Text>
            <TextInput
              style={styles.modalInput}
              placeholder="Valor recebido"
              placeholderTextColor={COLORS.textMuted}
              keyboardType="numeric"
              value={amount}
              onChangeText={setAmount}
              autoFocus
            />
            <View style={styles.modalActions}>
              <Pressable style={styles.modalCancel} onPress={() => { setPayingInvoice(null); setAmount(''); }}>
                <Text style={styles.modalCancelText}>Cancelar</Text>
              </Pressable>
              <Pressable style={styles.modalConfirm} onPress={confirmPayment}>
                <Text style={styles.modalConfirmText}>Confirmar</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  summaryCard: { backgroundColor: COLORS.surface, borderRadius: 16, padding: 20, marginHorizontal: 20, alignItems: 'center' },
  summaryLabel: { color: COLORS.textMuted, fontSize: 13 },
  summaryValue: { color: COLORS.accent, fontSize: 28, fontWeight: '700', marginTop: 4 },
  callBtn: { flexDirection: 'row', gap: 6, alignItems: 'center', backgroundColor: COLORS.primary, borderRadius: 10, paddingVertical: 8, paddingHorizontal: 16, marginTop: 12 },
  callBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },
  list: { padding: 20, gap: 10 },
  row: { backgroundColor: COLORS.surface, borderRadius: 12, padding: 14, gap: 10 },
  rowInfo: {},
  rowNumber: { color: '#FFFFFF', fontSize: 14, fontWeight: '600' },
  rowMeta: { color: COLORS.textMuted, fontSize: 12, marginTop: 2 },
  payBtn: { backgroundColor: COLORS.primary, borderRadius: 10, paddingVertical: 10, alignItems: 'center' },
  payBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center' },
  modalBox: { backgroundColor: COLORS.surface, borderRadius: 16, padding: 20, width: '85%' },
  modalTitle: { color: '#FFFFFF', fontSize: 16, fontWeight: '600' },
  modalSubtitle: { color: COLORS.textMuted, fontSize: 13, marginTop: 4, marginBottom: 12 },
  modalInput: { backgroundColor: COLORS.background, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 14, fontSize: 18, color: '#FFFFFF', textAlign: 'center' },
  modalActions: { flexDirection: 'row', gap: 10, marginTop: 16 },
  modalCancel: { flex: 1, backgroundColor: COLORS.background, borderRadius: 12, paddingVertical: 12, alignItems: 'center' },
  modalCancelText: { color: COLORS.textMuted, fontSize: 14, fontWeight: '600' },
  modalConfirm: { flex: 1, backgroundColor: COLORS.primary, borderRadius: 12, paddingVertical: 12, alignItems: 'center' },
  modalConfirmText: { color: '#FFFFFF', fontSize: 14, fontWeight: '600' },
});