import { ScreenHeader } from '@/src/components/ScreenHeader';
import { UndoToast } from '@/src/components/UndoToast';
import { VoiceInputButton } from '@/src/components/VoiceInputButton';
import { COLORS } from '@/src/constants/colors';
import { db } from '@/src/db/client';
import { CustomerRepository } from '@/src/repositories/customer.repository';
import { InvoiceRepository } from '@/src/repositories/invoice.repository';
import { ProductRepository } from '@/src/repositories/product.repository';
import { parseVoiceCommand } from '@/src/services/voice-command.service';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { ChevronRight, Minus, Plus, Search, User } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { Alert, FlatList, Image, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

const productRepo = new ProductRepository(db);
const invoiceRepo = new InvoiceRepository(db);
const customerRepo = new CustomerRepository(db);

type Customer = { id: string; name: string; type: 'cliente' | 'fornecedor' };
type Product = { id: string; name: string; salePrice: number; unit: string; photoUri: string | null };
type CartLine = { productId: string; name: string; unitPrice: number; quantity: number };

export default function NovaFatura() {
  const [products, setProducts] = useState<Product[]>([]);
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState<CartLine[]>([]);
  const [saving, setSaving] = useState(false);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [paymentStatus, setPaymentStatus] = useState<'pago' | 'caderneta'>('pago');

  const [showCustomerPicker, setShowCustomerPicker] = useState(false);
  const [undoState, setUndoState] = useState<{ line: CartLine; timeoutRef: ReturnType<typeof setTimeout> } | null>(null);


  const { repeatFrom } = useLocalSearchParams<{ repeatFrom?: string }>();

  useFocusEffect(
    useCallback(() => {
      productRepo.findAllOrderedByPopularity().then(setProducts)
      customerRepo.findAll().then((all) => setCustomers(all.filter((c) => c.type === 'cliente')));
    }, [])
  );

  useEffect(() => {
    if (!selectedCustomer) setPaymentStatus('pago');
  }, [selectedCustomer]);

  useEffect(() => {
    if (repeatFrom) {
      invoiceRepo.findWithItems(repeatFrom).then((prev) => {
        setCart(
          prev.items.map((i) => ({
            productId: i.productId,
            name: i.productName,
            unitPrice: i.unitPrice,
            quantity: i.quantity,
          }))
        );
      });
    }
  }, [repeatFrom]);

  function handleVoiceCommand(text: string) {
    const result = parseVoiceCommand(text, products);

    if (!result) {
      Alert.alert('Não encontrei', `Não achei nenhum produto parecido com "${text}".`);
      return;
    }

    setCart((prev) => {
      const existing = prev.find((l) => l.productId === result.product.id);
      if (existing) {
        return prev.map((l) =>
          l.productId === result.product.id ? { ...l, quantity: l.quantity + result.quantity } : l
        );
      }
      return [
        ...prev,
        { productId: result.product.id, name: result.product.name, unitPrice: result.product.salePrice, quantity: result.quantity },
      ];
    });
  }

  async function handleEmitir() {
    if (cart.length === 0 || saving) return;
    setSaving(true);
    try {
      const invoiceId = await invoiceRepo.create({
        customerId: selectedCustomer?.id,
        paymentStatus,
        items: cart.map((l) => ({
          productId: l.productId,
          productName: l.name,
          quantity: l.quantity,
          unitPrice: l.unitPrice,
        })),
      });
      router.replace(`/(tabs)/faturas/${invoiceId}`);
    } catch {
      Alert.alert('Erro', 'Não foi possível criar a fatura.');
      setSaving(false);
    }
  }

  const filtered = products.filter((p) => p.name.toLowerCase().includes(search.toLowerCase()));
  const total = cart.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0);

  function addOne(product: Product) {
    setCart((prev) => {
      const existing = prev.find((l) => l.productId === product.id);
      if (existing) {
        return prev.map((l) => (l.productId === product.id ? { ...l, quantity: l.quantity + 1 } : l));
      }
      return [...prev, { productId: product.id, name: product.name, unitPrice: product.salePrice, quantity: 1 }];
    });
  }

  function removeOne(productId: string) {
    const line = cart.find((l) => l.productId === productId);
    if (!line) return;

    if (line.quantity === 1) {
      // última unidade: some do carrinho, oferece desfazer
      setCart((prev) => prev.filter((l) => l.productId !== productId));
      setUndoState({ line, timeoutRef: setTimeout(() => setUndoState(null), 5000) });
    } else {
      setCart((prev) => prev.map((l) => (l.productId === productId ? { ...l, quantity: l.quantity - 1 } : l)));
    }
  }

  function handleUndo() {
    if (!undoState) return;
    clearTimeout(undoState.timeoutRef);
    setCart((prev) => [...prev, undoState.line]);
    setUndoState(null);
  }

  return (
    <View style={styles.container}>
      <ScreenHeader title='Emissão de Fatura' />
      <Pressable style={styles.customerSelector} onPress={() => setShowCustomerPicker(true)}>
        <User color="#8A8A8A" size={18} />
        <Text style={styles.customerSelectorText}>
          {selectedCustomer ? selectedCustomer.name : 'Sem cliente (venda avulsa)'}
        </Text>
        <ChevronRight color="#8A8A8A" size={18} />
      </Pressable>

      <View style={styles.searchBox}>
          <Search color={COLORS.textMuted} size={18} />
          <TextInput
            style={[styles.searchInput, styles.productInfo]}
            placeholder="Procurar produto..."
            placeholderTextColor={COLORS.textMuted}
            value={search}
            onChangeText={setSearch}
            />
        <VoiceInputButton onResult={handleVoiceCommand} size={48} />
      </View>

      <FlatList
        data={filtered}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => {
          const line = cart.find((l) => l.productId === item.id);
          return (
            <View style={styles.productRow}>
              {item.photoUri ? (
                <Image source={{ uri: item.photoUri }} style={styles.productThumb} />
              ) : (
                <View style={styles.productThumbPlaceholder} />
              )}
              <Pressable style={styles.productInfo} onPress={() => addOne(item)}>
                <Text style={styles.productName}>{item.name}</Text>
                <Text style={styles.productPrice}>{item.salePrice.toLocaleString('pt-AO')} Kz</Text>
              </Pressable>

              {line ? (
                <View style={styles.stepper}>
                  <Pressable style={styles.stepperBtn} onPress={() => removeOne(item.id)}>
                    <Minus color="#FFFFFF" size={16} />
                  </Pressable>
                  <Text style={styles.stepperValue}>{line.quantity}</Text>
                  <Pressable style={styles.stepperBtn} onPress={() => addOne(item)}>
                    <Plus color="#FFFFFF" size={16} />
                  </Pressable>
                </View>
              ) : (
                <Pressable style={styles.addBtn} onPress={() => addOne(item)}>
                  <Plus color={COLORS.primary} size={18} />
                </Pressable>
              )}
            </View>
          );
        }}
      />

      {cart.length > 0 && (
        <View style={styles.footer}>
          <View>
            <Text style={styles.footerLabel}>Total</Text>
            <Text style={styles.footerTotal}>{total.toLocaleString('pt-AO')} Kz</Text>
          </View>
          <Pressable style={styles.confirmBtn} onPress={handleEmitir} disabled={saving}>
            <Text style={styles.confirmText}>{saving ? 'A emitir...' : 'Emitir Fatura'}</Text>
          </Pressable>
        </View>
      )}
      <UndoToast
        visible={!!undoState}
        message={`${undoState?.line.name} removido`}
        onUndo={handleUndo}
        onExpire={() => setUndoState(null)}
      />

      <Modal visible={showCustomerPicker} transparent animationType="slide">
        <View style={styles.pickerOverlay}>
          <View style={styles.pickerBox}>
            <Text style={styles.pickerTitle}>Selecionar cliente</Text>

            <Pressable
              style={styles.pickerRow}
              onPress={() => { setSelectedCustomer(null); setShowCustomerPicker(false); }}
            >
              <Text style={styles.pickerRowText}>Sem cliente (venda avulsa)</Text>
            </Pressable>

            <FlatList
              data={customers}
              keyExtractor={(item) => item.id}
              renderItem={({ item }) => (
                <Pressable
                  style={styles.pickerRow}
                  onPress={() => { setSelectedCustomer(item); setShowCustomerPicker(false); }}
                >
                  <Text style={styles.pickerRowText}>{item.name}</Text>
                </Pressable>
              )}
            />

            {selectedCustomer && (
              <View style={styles.paymentRow}>
                <Pressable
                  style={[styles.paymentChip, paymentStatus === 'pago' && styles.paymentChipActive]}
                  onPress={() => setPaymentStatus('pago')}
                >
                  <Text style={[styles.paymentChipText, paymentStatus === 'pago' && styles.paymentChipTextActive]}>
                    Pago agora
                  </Text>
                </Pressable>
                <Pressable
                  style={[styles.paymentChip, paymentStatus === 'caderneta' && styles.paymentChipActiveCaderneta]}
                  onPress={() => setPaymentStatus('caderneta')}
                >
                  <Text style={[styles.paymentChipText, paymentStatus === 'caderneta' && styles.paymentChipTextActive]}>
                    Caderneta (a receber)
                  </Text>
                </Pressable>
              </View>
            )}

            <Pressable style={styles.pickerClose} onPress={() => setShowCustomerPicker(false)}>
              <Text style={styles.pickerCloseText}>Cancelar</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 20,
    marginTop: 12,
    borderRadius: 12,
    paddingHorizontal: 14,
    gap: 8,
  },
  searchRow: { flexDirection: 'row', gap: 10, alignItems: 'center', backgroundColor: COLORS.surface },
  searchInput: { borderRadius: 12, paddingHorizontal: 16, paddingVertical: 14, fontSize: 16, color: '#FFFFFF' },
  list: { padding: 20, gap: 10 },
  productRow: {
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  productInfo: { flex: 1 },
  productName: { color: '#FFFFFF', fontSize: 15, fontWeight: '500' },
  productPrice: { color: '#8A8A8A', fontSize: 13, marginTop: 2 },
  addBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: COLORS.background, alignItems: 'center', justifyContent: 'center' },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  stepperBtn: { width: 32, height: 32, borderRadius: 16, backgroundColor: COLORS.primary, alignItems: 'center', justifyContent: 'center' },
  stepperValue: { color: '#FFFFFF', fontSize: 16, fontWeight: '600', minWidth: 20, textAlign: 'center' },
  footer: {
    backgroundColor: COLORS.surface,
    padding: 20,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: COLORS.background,
  },
  footerLabel: { color: '#8A8A8A', fontSize: 13 },
  footerTotal: { color: '#FFFFFF', fontSize: 20, fontWeight: '700' },
  confirmBtn: { backgroundColor: '#1877F2', borderRadius: 12, paddingVertical: 14, paddingHorizontal: 24 },
  confirmText: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
  customerSelector: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.surface,
    marginHorizontal: 20,
    marginTop: 60,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  customerSelectorText: { flex: 1, color: '#FFFFFF', fontSize: 14 },
  pickerOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  pickerBox: { backgroundColor: COLORS.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, maxHeight: '70%' },
  pickerTitle: { color: '#FFFFFF', fontSize: 16, fontWeight: '600', marginBottom: 12 },
  pickerRow: { paddingVertical: 14, borderTopWidth: 1, borderTopColor: COLORS.background },
  pickerRowText: { color: '#FFFFFF', fontSize: 15 },
  pickerClose: { paddingVertical: 14, alignItems: 'center', marginTop: 8 },
  pickerCloseText: { color: '#8A8A8A', fontSize: 14, fontWeight: '600' },
  paymentRow: { flexDirection: 'row', gap: 10, marginHorizontal: 20, marginTop: 10 },
  paymentChip: { flex: 1, backgroundColor: COLORS.surface, borderRadius: 12, paddingVertical: 12, alignItems: 'center' },
  paymentChipActive: { backgroundColor: COLORS.primary },
  paymentChipActiveCaderneta: { backgroundColor: COLORS.accent },
  paymentChipText: { color: COLORS.textMuted, fontSize: 13, fontWeight: '600' },
  paymentChipTextActive: { color: '#FFFFFF' },
  productThumb: { width: 40, height: 40, borderRadius: 8, marginRight: 10 },
  productThumbPlaceholder: { width: 40, height: 40, borderRadius: 8, backgroundColor: COLORS.surfaceAlt, marginRight: 10 },
});