import { CallSupplierModal } from '@/src/components/CallSupplierModal';
import { DismissKeyboardView } from '@/src/components/DismissKeyboardView';
import { UndoToast } from '@/src/components/UndoToast';
import { VoiceInputButton } from '@/src/components/VoiceInputButton';
import { theme } from '@/src/constants/theme';
import { getUnitSuffix } from '@/src/constants/unit-labels';
import { db } from '@/src/db/client';
import { CustomerRepository } from '@/src/repositories/customer.repository';
import { InvoiceRepository } from '@/src/repositories/invoice.repository';
import { ProductRepository } from '@/src/repositories/product.repository';
import { parseVoiceCommand } from '@/src/services/voice-command.service';
import { isValidAngolaPhone } from '@/src/utils/validation';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  ChevronRight,
  Minus,
  Package,
  Plus,
  Search,
  User,
  Wallet,
  X,
} from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

type Customer = { id: string; name: string; type: 'cliente' | 'fornecedor' };
type Product = { id: string; name: string; salePrice: number; unit: string; photoUri: string | null, stock: number };
type CartLine = { productId: string; name: string; unitPrice: number; quantity: number };

const productRepo = new ProductRepository(db)
const customerRepo = new CustomerRepository(db)
const invoiceRepo = new InvoiceRepository(db)

const FRACTIONABLE_UNITS = ['kg', 'litro'];

export default function NovaFatura() {
  const [products, setProducts] = useState<Product[]>([]);
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState<CartLine[]>([]);
  const [saving, setSaving] = useState(false);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [paymentStatus, setPaymentStatus] = useState<'pago' | 'caderneta'>('pago');
  const [initialPaidAmount, setInitialPaidAmount] = useState('');

  const [showCustomerPicker, setShowCustomerPicker] = useState(false);
  const [showNewCustomerForm, setShowNewCustomerForm] = useState(false);
  const [newCustomerName, setNewCustomerName] = useState('');
  const [newCustomerPhone, setNewCustomerPhone] = useState('');
  const [creatingCustomer, setCreatingCustomer] = useState(false);
  const [insufficientStockProduct, setInsufficientStockProduct] = useState<Product | null>(null);
  const [showCallSupplier, setShowCallSupplier] = useState(false);
  const [undoState, setUndoState] = useState<{ line: CartLine; timeoutRef: ReturnType<typeof setTimeout> } | null>(null);

  const { repeatFrom } = useLocalSearchParams<{ repeatFrom?: string }>();
  const phoneError = newCustomerPhone.length > 0 && !isValidAngolaPhone(newCustomerPhone)

  useFocusEffect(
    useCallback(() => {
      productRepo.findAllOrderedByPopularity().then(setProducts);
      customerRepo.findAll().then((all) => setCustomers(all.filter((c) => c.type === 'cliente')));
    }, [])
  );

  // resetar sempre que muda de cliente ou de tipo de pagamento
  useEffect(() => {
    if (!selectedCustomer) { setPaymentStatus('pago'); setInitialPaidAmount(''); }
  }, [selectedCustomer]);

  useEffect(() => {
    if (paymentStatus === 'pago') setInitialPaidAmount('');
  }, [paymentStatus]);

  useEffect(() => {
    if (!showCustomerPicker) {
      setShowNewCustomerForm(false);
      setNewCustomerName('');
      setNewCustomerPhone('');
    }
  }, [showCustomerPicker]);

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
        return prev.map((l) => (l.productId === result.product.id ? { ...l, quantity: l.quantity + result.quantity } : l));
      }
      return [...prev, { productId: result.product.id, name: result.product.name, unitPrice: result.product.salePrice, quantity: result.quantity }];
    });
  }

  async function handleEmitir() {
    if (cart.length === 0 || saving) return;
    setSaving(true);
    try {
      const invoiceId = await invoiceRepo.create({
        customerId: selectedCustomer?.id,
        paymentStatus,
        initialPaidAmount: paymentStatus === 'caderneta' ? Number(initialPaidAmount) || 0 : undefined,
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

  async function handleCreateAndSelectCustomer() {
    if (!newCustomerName.trim() || creatingCustomer || phoneError) return;
    setCreatingCustomer(true);
    try {
      const customerId = await customerRepo.create({
        type: 'cliente',
        name: newCustomerName.trim(),
        phone: newCustomerPhone.length > 0 ? newCustomerPhone.replace(/\D/g, '') : undefined
      });
      setSelectedCustomer({ id: customerId, name: newCustomerName.trim(), type: 'cliente' });
      setNewCustomerName('');
      setNewCustomerPhone('');
      setShowNewCustomerForm(false);
      setShowCustomerPicker(false);
    } catch {
      Alert.alert('Erro', 'Não foi possível criar o cliente.');
    } finally {
      setCreatingCustomer(false);
    }
  }

  const filtered = products.filter((p) => p.name.toLowerCase().includes(search.toLowerCase().trim()));
  const total = cart.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0);

  function getIncrement(unit: string): number {
    return FRACTIONABLE_UNITS.includes(unit) ? 0.5 : 1;
  }

  function addOne(product: Product) {
    const existing = cart.find((l) => l.productId === product.id);
    const currentQtyInCart = existing?.quantity ?? 0;
    const increment = getIncrement(product.unit);
    const wouldBeQty = currentQtyInCart + increment;

    if (product.stock !== undefined && wouldBeQty > product.stock) {
      setInsufficientStockProduct(product);
      return;
    }

    setCart((prev) => {
      if (existing) {
        return prev.map((l) => (l.productId === product.id ? { ...l, quantity: l.quantity + increment } : l));
      }
      return [...prev, { productId: product.id, name: product.name, unitPrice: product.salePrice, quantity: increment }];
    });
  }

  function removeOne(productId: string) {
    const line = cart.find((l) => l.productId === productId);
    if (!line) return;

    if (line.quantity === 1) {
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
    <DismissKeyboardView>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 20}
      >
        <View style={styles.container}>
          <View style={styles.headerRow}>
            <Pressable style={styles.backBtn} onPress={() => router.back()} hitSlop={12}>
              <ArrowLeft size={22} color={theme.colors.onBackground} />
            </Pressable>
            <Text style={styles.textTitle}>Registar Venda</Text>
            <View style={{ width: 20 }} />
          </View>
          {/* Selector de Cliente / Caderneta */}
          <Pressable style={styles.customerSelector} onPress={() => setShowCustomerPicker(true)}>
            <User color={theme.colors.primary} size={20} />
            <Text style={styles.customerSelectorText}>
              {selectedCustomer ? selectedCustomer.name : 'Sem cliente (venda avulsa)'}
            </Text>
            <ChevronRight color={theme.colors.outline} size={18} />
          </Pressable>

          {/* Caixa de Busca com Pesquisa por Voz */}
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
            <VoiceInputButton onResult={handleVoiceCommand} size={44} />
          </View>

          {/* Grid / Lista de Produtos */}
          <FlatList
            keyboardShouldPersistTaps="handled"
            data={filtered}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.list}
            ListEmptyComponent={
              products.length === 0 ? (
                // Nenhum produto cadastrado ainda — orientação clara, não uma busca vazia
                <View style={styles.noProducts}>
                  <View style={styles.noProductsIconCircle}>
                    <Package color={theme.colors.outline} size={36} />
                  </View>
                  <Text style={styles.noProductsTitle}>Ainda não tens produtos</Text>
                  <Text style={styles.noProductsSubtext}>
                    Cadastra o teu primeiro produto para começares a vender.
                  </Text>
                  <Pressable
                    style={styles.noProductsCta}
                    onPress={() => router.push('/(tabs)/estoque/novo')}
                  >
                    <Plus size={20} color={theme.colors.onPrimary} />
                    <Text style={styles.noProductsCtaText}>Criar Primeiro Produto</Text>
                  </Pressable>
                </View>
              ) : search.length > 0 ? (
                // Já existem produtos, mas a busca não encontrou nada
                <View style={styles.noResults}>
                  <Text style={styles.noResultsText}>Nenhum produto encontrado para "{search}"</Text>
                  <Pressable style={styles.createProductBtn} onPress={() => router.push({
                    pathname: '/(tabs)/estoque/novo',
                    params: { prefillName: search, returnTo: '/(tabs)/faturas/novo' },
                  })}>
                    <Plus size={16} color={theme.colors.primary} />
                    <Text style={styles.createProductBtnText}>Cadastrar "{search}" como novo produto</Text>
                  </Pressable>
                </View>
              ) : null
            }
            renderItem={({ item }) => {
              const line = cart.find((l) => l.productId === item.id);
              return (
                <View style={styles.productRow}>
                  {item.photoUri ? (
                    <Image source={{ uri: item.photoUri }} style={styles.productThumb} />
                  ) : (
                    <View style={styles.productThumbPlaceholder}>
                      <Package color={theme.colors.outline} size={24} />
                    </View>
                  )}
                  <Pressable style={styles.productInfo} onPress={() => addOne(item)}>
                    <Text style={styles.productName}>{item.name}</Text>
                    <Text style={styles.productPrice}>{item.salePrice.toLocaleString('pt-AO')} Kz / {getUnitSuffix(item.unit, 1)}</Text>
                  </Pressable>

                  {line ? (
                    <View style={styles.stepper}>
                      <Pressable style={styles.stepperBtn} onPress={() => removeOne(item.id)}>
                        <Minus color={theme.colors.onPrimary} size={16} />
                      </Pressable>
                      <Text style={styles.stepperValue}>{line.quantity}</Text>
                      <Pressable style={styles.stepperBtn} onPress={() => addOne(item)}>
                        <Plus color={theme.colors.onPrimary} size={16} />
                      </Pressable>
                    </View>
                  ) : (
                    <Pressable style={styles.addBtn} onPress={() => addOne(item)}>
                      <Plus color={theme.colors.primary} size={20} />
                    </Pressable>
                  )}
                </View>
              );
            }}
          />

          {selectedCustomer && (
            <View style={styles.paymentRow}>
              <Pressable
                style={[styles.paymentChip, paymentStatus === 'pago' && styles.paymentChipActive]}
                onPress={() => setPaymentStatus('pago')}
              >
                <Wallet size={16} color={paymentStatus === 'pago' ? theme.colors.onPrimary : theme.colors.onSurface} />
                <Text style={[styles.paymentChipText, paymentStatus === 'pago' && styles.paymentChipTextActive]}>
                  Pago agora
                </Text>
              </Pressable>

              <Pressable
                style={[styles.paymentChip, paymentStatus === 'caderneta' && styles.paymentChipActiveCaderneta]}
                onPress={() => setPaymentStatus('caderneta')}
              >
                <BookOpen size={16} color={paymentStatus === 'caderneta' ? theme.colors.onPrimary : theme.colors.onSurface} />
                <Text style={[styles.paymentChipText, paymentStatus === 'caderneta' && styles.paymentChipTextActive]}>
                  Caderneta (a receber)
                </Text>
              </Pressable>
            </View>
          )}

          {selectedCustomer && paymentStatus === 'caderneta' && (
            <View style={styles.partialPayRow}>
              <Text style={styles.partialPayLabel}>Pagou alguma coisa agora? (opcional)</Text>
              <TextInput
                style={styles.partialPayInput}
                placeholder="0"
                placeholderTextColor={theme.colors.outline}
                keyboardType="numeric"
                value={initialPaidAmount}
                onChangeText={setInitialPaidAmount}
              />
            </View>
          )}

          {/* Rodapé Fixo do Carrinho e Emissão */}
          {cart.length > 0 && (
            <View style={styles.footer}>
              <View>
                <Text style={styles.footerLabel}>Total a Pagar</Text>
                <Text style={styles.footerTotal}>{total.toLocaleString('pt-AO')} Kz</Text>
              </View>

              <Pressable style={styles.confirmBtn} onPress={handleEmitir} disabled={saving}>
                <Text style={styles.confirmText}>{saving ? 'A emitir...' : 'Emitir Fatura'}</Text>
              </Pressable>
            </View>
          )}

          {/* Toast de Desfazer Item Removido */}
          <UndoToast
            visible={!!undoState}
            message={`${undoState?.line.name} removido`}
            onUndo={handleUndo}
            onExpire={() => setUndoState(null)}
          />

          {/* Modal de Seleção de Cliente e Estado do Pagamento */}
          <Modal visible={showCustomerPicker} transparent animationType="slide">
            <DismissKeyboardView>
              <KeyboardAvoidingView
                style={{ flex: 1 }}
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
              >
                <Pressable style={styles.pickerOverlay} onPress={() => setShowCustomerPicker(false)}>
                  <Pressable style={styles.pickerBox} onPress={() => { }}>

                    {!showNewCustomerForm ? (
                      <>
                        <Pressable style={styles.pickerRow} onPress={() => { setSelectedCustomer(null); setShowCustomerPicker(false); }}>
                          <Text style={styles.pickerRowText}>Sem cliente (venda avulsa)</Text>
                        </Pressable>

                        <FlatList
                          keyboardShouldPersistTaps="handled"
                          data={customers}
                          keyExtractor={(item) => item.id}
                          style={{ maxHeight: 280 }}
                          renderItem={({ item }) => (
                            <Pressable style={styles.pickerRow} onPress={() => { setSelectedCustomer(item); setShowCustomerPicker(false); }}>
                              <Text style={styles.pickerRowText}>{item.name}</Text>
                            </Pressable>
                          )}
                        />

                        <Pressable style={styles.newCustomerBtn} onPress={() => setShowNewCustomerForm(true)}>
                          <Plus size={18} color={theme.colors.primary} />
                          <Text style={styles.newCustomerBtnText}>Cadastrar novo cliente</Text>
                        </Pressable>

                        <Pressable style={styles.pickerClose} onPress={() => setShowCustomerPicker(false)}>
                          <Text style={styles.pickerCloseText}>Cancelar</Text>
                        </Pressable>
                      </>
                    ) : (
                      <View style={styles.newCustomerForm}>
                        <Text style={styles.modalLabel}>Nome do cliente</Text>
                        <TextInput style={styles.modalInput} value={newCustomerName} onChangeText={setNewCustomerName} autoFocus />
                        <Text style={styles.modalLabel}>Telefone (opcional)</Text>
                        <TextInput style={styles.modalInput} keyboardType="phone-pad" value={newCustomerPhone} onChangeText={setNewCustomerPhone} />
                        {phoneError && <Text style={{ color: theme.colors.error }}>Verificar o número de telefone</Text>}
                        <View style={styles.modalActions}>
                          <Pressable style={styles.modalCancel} onPress={() => setShowNewCustomerForm(false)}>
                            <Text style={styles.modalCancelText}>Voltar</Text>
                          </Pressable>
                          <Pressable style={styles.modalConfirm} onPress={handleCreateAndSelectCustomer} disabled={!newCustomerName.trim() || creatingCustomer}>
                            <Text style={styles.modalConfirmText}>{creatingCustomer ? 'A criar...' : 'Criar e Selecionar'}</Text>
                          </Pressable>
                        </View>
                      </View>
                    )}
                  </Pressable>
                </Pressable>
              </KeyboardAvoidingView>
            </DismissKeyboardView>
          </Modal>

          {/* modal de aviso, com dois caminhos: comprar mais ou ligar ao fornecedor */}

          <Modal visible={!!insufficientStockProduct} transparent animationType="fade">
            <Pressable style={styles.pickerOverlay} onPress={() => setInsufficientStockProduct(null)}>
              <Pressable style={styles.pickerBox} onPress={() => { }}>
                <View style={styles.insufficientHeader}>
                  <AlertTriangle size={22} color={theme.colors.error} />
                  <Text style={styles.pickerTitle}>Stock insuficiente</Text>
                </View>
                <Text style={styles.modalSubtitle}>
                  Só tens {insufficientStockProduct?.stock ?? 0} {getUnitSuffix(insufficientStockProduct?.unit ?? 'unidade', insufficientStockProduct?.stock ?? 0)} de {insufficientStockProduct?.name}.
                </Text>

                <Pressable
                  style={styles.modalPrimaryBtn}
                  onPress={() => {
                    router.push(`/(tabs)/estoque/produto/${insufficientStockProduct?.id}`);
                    setInsufficientStockProduct(null);
                  }}
                >
                  <Text style={styles.modalPrimaryBtnText}>Repor Stock Agora</Text>
                </Pressable>

                <Pressable
                  style={styles.modalSecondaryBtn}
                  onPress={() => setShowCallSupplier(true)}
                >
                  <Text style={styles.modalSecondaryBtnText}>Ligar ao Fornecedor</Text>
                </Pressable>

                <Pressable style={styles.pickerClose} onPress={() => setInsufficientStockProduct(null)}>
                  <Text style={styles.pickerCloseText}>Cancelar</Text>
                </Pressable>
              </Pressable>
            </Pressable>
          </Modal>

          <CallSupplierModal
            visible={showCallSupplier}
            productId={insufficientStockProduct?.id ?? null}
            productName={insufficientStockProduct?.name}
            onClose={() => { setShowCallSupplier(false); setInsufficientStockProduct(null); }}
          />
        </View>
      </KeyboardAvoidingView>
    </DismissKeyboardView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  headerRow: { flexDirection: 'row', gap: 10, justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 20, alignItems: 'center', marginVertical: 16, },
  header: { flexDirection: 'row', gap: 10, paddingHorizontal: 20, alignItems: 'center', marginVertical: 16, },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: theme.rounded.full,
    backgroundColor: theme.colors.surfaceContainerLow,
    justifyContent: 'center',
    alignItems: 'center',
  },
  textTitle: {
    color: theme.colors.onBackground,
    fontSize: 22,
    fontWeight: '700',
  },
  customerSelector: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.surfaceContainerLow,
    marginHorizontal: theme.spacing.marginMobile,
    marginTop: theme.spacing.stackMd,
    padding: theme.spacing.stackMd,
    borderRadius: theme.rounded.default,
    gap: theme.spacing.stackSm,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
  },
  customerSelectorText: {
    flex: 1,
    ...theme.typography.labelBold,
    color: theme.colors.onBackground,
  },
  searchBox: { flex: 1, flexDirection: 'row', alignItems: 'center', backgroundColor: theme.colors.surfaceContainerLow, borderRadius: 12, paddingHorizontal: 14 },
  searchInput: {
    flex: 1,
    ...theme.typography.bodyMd,
    color: theme.colors.onBackground,
  },
  list: {
    paddingHorizontal: theme.spacing.marginMobile,
    paddingBottom: 120,
  },
  productRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.surfaceContainerLowest,
    padding: theme.spacing.stackSm,
    borderRadius: theme.rounded.default,
    marginBottom: theme.spacing.stackSm,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
  },
  productThumb: {
    width: 48,
    height: 48,
    borderRadius: theme.rounded.sm,
  },
  productThumbPlaceholder: {
    width: 48,
    height: 48,
    borderRadius: theme.rounded.sm,
    backgroundColor: theme.colors.surfaceContainerHigh,
    alignItems: 'center',
    justifyContent: 'center'
  },
  productInfo: {
    flex: 1,
    marginLeft: theme.spacing.stackMd,
  },
  productName: {
    ...theme.typography.labelBold,
    color: theme.colors.onBackground,
  },
  productPrice: {
    ...theme.typography.bodyMd,
    color: theme.colors.primary,
    fontWeight: '700',
  },
  addBtn: {
    width: 40,
    height: 40,
    borderRadius: theme.rounded.full,
    backgroundColor: theme.colors.surfaceContainerLow,
    justifyContent: 'center',
    alignItems: 'center',
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.surfaceContainer,
    borderRadius: theme.rounded.full,
    padding: 2,
    gap: theme.spacing.stackSm,
  },
  stepperBtn: {
    width: 32,
    height: 32,
    borderRadius: theme.rounded.full,
    backgroundColor: theme.colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  stepperValue: {
    ...theme.typography.labelBold,
    color: theme.colors.onBackground,
  },
  footer: {
    // position: 'absolute',
    // bottom: 0,
    // left: 0,
    // right: 0,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: theme.colors.surfaceContainerLowest,
    paddingHorizontal: theme.spacing.marginMobile,
    paddingVertical: theme.spacing.stackMd,
    borderTopWidth: 1,
    borderTopColor: theme.colors.outlineVariant,
    // marginBottom: 20
  },
  footerLabel: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
  },
  footerTotal: {
    ...theme.typography.headlineLg,
    color: theme.colors.primary,
  },
  confirmBtn: {
    height: 56, // Fat-Finger
    backgroundColor: theme.colors.primary,
    borderRadius: theme.rounded.full,
    paddingHorizontal: theme.spacing.stackLg,
    justifyContent: 'center',
    alignItems: 'center',
  },
  confirmText: {
    ...theme.typography.mobileAction,
    color: theme.colors.onPrimary,
  },
  pickerRow: {
    paddingVertical: theme.spacing.stackMd,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.surfaceContainer,
  },
  pickerRowText: {
    ...theme.typography.bodyLg,
    color: theme.colors.onBackground,
  },
  paymentRow: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 20,
    marginTop: 10,
  },
  paymentChip: {
    flex: 1,
    flexDirection: 'row',
    gap: 6,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.surfaceContainerLow,
    borderRadius: 12,
    paddingVertical: 12,
  },
  paymentChipActive: {
    backgroundColor: theme.colors.primary,
  },
  paymentChipActiveCaderneta: {
    backgroundColor: theme.colors.tertiary,
  },
  paymentChipText: {
    color: theme.colors.onSurface,
    fontSize: 13,
    fontWeight: '600',
  },
  paymentChipTextActive: {
    color: theme.colors.onPrimary,
  },
  partialPayRow: {
    paddingHorizontal: 20,
    marginTop: 12,
  },
  partialPayLabel: {
    color: theme.colors.onSurfaceVariant,
    fontSize: 13,
    marginBottom: 6,
  },
  partialPayInput: {
    backgroundColor: theme.colors.surfaceContainerLow,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 16,
    color: theme.colors.onSurface,
  },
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
  newCustomerBtn: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    marginTop: 4,
    borderTopWidth: 1,
    borderTopColor: theme.colors.outlineVariant,
  },
  newCustomerBtnText: {
    color: theme.colors.primary,
    fontSize: 14,
    fontWeight: '600',
  },
  newCustomerForm: {
    gap: 4,
  },
  modalLabel: {
    color: theme.colors.onSurfaceVariant,
    fontSize: 13,
    marginTop: 12,
    marginBottom: 6,
  },
  modalInput: {
    backgroundColor: theme.colors.surfaceContainer,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 16,
    color: theme.colors.onSurface,
  },
  modalActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
  },
  modalCancel: {
    flex: 1,
    backgroundColor: theme.colors.surfaceContainer,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  modalCancelText: {
    color: theme.colors.onSurfaceVariant,
    fontSize: 14,
    fontWeight: '600',
  },
  modalConfirm: {
    flex: 1,
    backgroundColor: theme.colors.primary,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  modalConfirmText: {
    color: theme.colors.onPrimary,
    fontSize: 14,
    fontWeight: '600',
  },
  noProducts: {
    alignItems: 'center',
    paddingVertical: 48,
    paddingHorizontal: 24,
    gap: 8,
  },
  noProductsIconCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: theme.colors.surfaceContainerLow,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  noProductsTitle: {
    color: theme.colors.onSurface,
    fontSize: 17,
    fontWeight: '700',
  },
  noProductsSubtext: {
    color: theme.colors.onSurfaceVariant,
    fontSize: 14,
    textAlign: 'center',
  },
  noProductsCta: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    backgroundColor: theme.colors.primary,
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 24,
    marginTop: 16,
  },
  noProductsCtaText: {
    color: theme.colors.onPrimary,
    fontSize: 15,
    fontWeight: '600',
  },
  pickerOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pickerBox: {
    backgroundColor: theme.colors.surfaceContainerLowest,
    borderRadius: 20,
    padding: 20,
    width: '85%',
  },
  insufficientHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 8,
  },
  pickerTitle: {
    color: theme.colors.onSurface,
    fontSize: 16,
    fontWeight: '700',
  },
  modalSubtitle: {
    color: theme.colors.onSurfaceVariant,
    fontSize: 13,
    marginBottom: 16,
  },
  modalPrimaryBtn: {
    backgroundColor: theme.colors.primary,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginBottom: 10,
  },
  modalPrimaryBtnText: {
    color: theme.colors.onPrimary,
    fontSize: 14,
    fontWeight: '600',
  },
  modalSecondaryBtn: {
    backgroundColor: theme.colors.surfaceContainer,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginBottom: 10,
  },
  modalSecondaryBtnText: {
    color: theme.colors.onSurface,
    fontSize: 14,
    fontWeight: '600',
  },
  pickerClose: {
    paddingVertical: 10,
    alignItems: 'center',
  },
  pickerCloseText: {
    color: theme.colors.onSurfaceVariant,
    fontSize: 13,
    fontWeight: '600',
  },
});