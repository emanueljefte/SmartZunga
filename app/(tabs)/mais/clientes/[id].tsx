import { ScreenHeader } from '@/src/components/ScreenHeader';
import { COLORS } from '@/src/constants/colors';
import { db } from '@/src/db/client';
import { CustomerRepository } from '@/src/repositories/customer.repository';
import { InvoiceRepository } from '@/src/repositories/invoice.repository';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { FileText, Trash2 } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

const customerRepo = new CustomerRepository(db);
const invoiceRepo = new InvoiceRepository(db);

type Customer = { id: string; type: 'cliente' | 'fornecedor'; name: string; phone: string | null };
type Invoice = { id: string; number: number; total: number; createdAt: Date };

export default function ClienteDetalhe() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [saving, setSaving] = useState(false);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [id])
  );

  async function load() {
    const [c, inv] = await Promise.all([customerRepo.findById(id), invoiceRepo.findByCustomer(id)]);
    setCustomer(c);
    setName(c?.name ?? '');
    setPhone(c?.phone ?? '');
    setInvoices(inv);
  }

  async function handleSave() {
    if (!name.trim() || saving) return;
    setSaving(true);
    await customerRepo.update(id, { name: name.trim(), phone: phone.trim() || undefined });
    setSaving(false);
  }

  function handleDelete() {
    Alert.alert('Remover', `Remover ${customer?.name}?`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Remover',
        style: 'destructive',
        onPress: async () => {
          await customerRepo.softDelete(id);
          router.back();
        },
      },
    ]);
  }

  if (!customer) return null;

  const totalSpent = invoices.reduce((sum, i) => sum + i.total, 0);

  return (
    <FlatList
      style={styles.container}
      contentContainerStyle={styles.content}
      data={invoices}
      keyExtractor={(item) => item.id}
      ListHeaderComponent={
        <>
          <ScreenHeader title={customer.type === 'cliente' ? 'Cliente' : 'Fornecedor'} />

          <Text style={styles.label}>Nome</Text>
          <TextInput style={styles.input} value={name} onChangeText={setName} onBlur={handleSave} />

          <Text style={styles.label}>Telefone</Text>
          <TextInput
            style={styles.input}
            value={phone}
            onChangeText={setPhone}
            onBlur={handleSave}
            keyboardType="phone-pad"
            placeholder="Sem número"
            placeholderTextColor="#8A8A8A"
          />

          {customer.type === 'cliente' && invoices.length > 0 && (
            <View style={styles.summaryCard}>
              <Text style={styles.summaryLabel}>Total comprado</Text>
              <Text style={styles.summaryValue}>{totalSpent.toLocaleString('pt-AO')} Kz</Text>
            </View>
          )}

          <Text style={styles.historyTitle}>
            {customer.type === 'cliente' ? 'Faturas' : 'Histórico'}
          </Text>

          {invoices.length === 0 && (
            <Text style={styles.emptyHistory}>Ainda sem faturas registadas</Text>
          )}
        </>
      }
      renderItem={({ item }) => (
        <Pressable style={styles.invoiceRow} onPress={() => router.push(`/(tabs)/faturas/${item.id}`)}>
          <FileText color="#8A8A8A" size={16} />
          <View style={styles.invoiceInfo}>
            <Text style={styles.invoiceNumber}>Fatura #{item.number}</Text>
            <Text style={styles.invoiceDate}>
              {new Date(item.createdAt).toLocaleDateString('pt-AO', { day: '2-digit', month: 'short' })}
            </Text>
          </View>
          <Text style={styles.invoiceTotal}>{item.total.toLocaleString('pt-AO')} Kz</Text>
        </Pressable>
      )}
      ListFooterComponent={
        <View>
          <Pressable style={[styles.btn, !name.trim() && styles.btnDisabled]} onPress={() => router.back()} disabled={!name.trim() || saving}>
                  <Text style={styles.btnText}>{saving ? 'A salvar...' : 'Salvar'}</Text>
                </Pressable>
        <Pressable style={styles.deleteBtn} onPress={handleDelete}>
          <Trash2 color={COLORS.danger} size={16} />
          <Text style={styles.deleteBtnText}>Remover</Text>
        </Pressable>
        </View>
      }
    />
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: 20, gap: 6 },
  badge: { backgroundColor: COLORS.primary, borderRadius: 8, paddingVertical: 4, paddingHorizontal: 10, alignSelf: 'flex-start', marginBottom: 12 },
  badgeFornecedor: { backgroundColor: COLORS.danger },
  badgeText: { color: '#FFFFFF', fontSize: 11, fontWeight: '600' },
  label: { color: '#8A8A8A', fontSize: 13, marginTop: 14, marginBottom: 6 },
  input: { backgroundColor: COLORS.surface, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 14, fontSize: 16, color: '#FFFFFF' },
  summaryCard: { backgroundColor: COLORS.surface, borderRadius: 12, padding: 16, marginTop: 20 },
  summaryLabel: { color: '#8A8A8A', fontSize: 13 },
  summaryValue: { color: '#FFFFFF', fontSize: 22, fontWeight: '700', marginTop: 4 },
  historyTitle: { color: '#8A8A8A', fontSize: 13, marginTop: 24, marginBottom: 8 },
  emptyHistory: { color: '#8A8A8A', fontSize: 13, fontStyle: 'italic' },
  invoiceRow: { backgroundColor: COLORS.surface, borderRadius: 12, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 },
  invoiceInfo: { flex: 1 },
  invoiceNumber: { color: '#FFFFFF', fontSize: 14, fontWeight: '500' },
  invoiceDate: { color: '#8A8A8A', fontSize: 12, marginTop: 2 },
  invoiceTotal: { color: COLORS.primary, fontSize: 14, fontWeight: '700' },
  deleteBtn: { flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', paddingVertical: 16, marginTop: 12 },
  deleteBtnText: { color: COLORS.danger, fontSize: 14, fontWeight: '600' },
  btn: { backgroundColor: COLORS.primary, borderRadius: 12, paddingVertical: 16, alignItems: 'center', marginTop: 28 },
  btnDisabled: { backgroundColor: COLORS.surface },
  btnText: { color: '#FFFFFF', fontSize: 16, fontWeight: '600' },
});