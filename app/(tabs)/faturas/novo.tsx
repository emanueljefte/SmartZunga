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
import { ParsedVoiceResult } from '@/src/services/voice-processing.service';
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
import { useCallback, useEffect, useRef, useState } from 'react';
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
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type Customer = { id: string; name: string; type: 'cliente' | 'fornecedor' };
type Product = { id: string; name: string; salePrice: number; unit: string; photoUri: string | null; stock: number };
type CartLine = { productId: string; name: string; unitPrice: number; quantity: number };

const productRepo = new ProductRepository(db);
const customerRepo = new CustomerRepository(db);
const invoiceRepo = new InvoiceRepository(db);

const FRACTIONABLE_UNITS = ['kg', 'litro'];

export default function NovaFatura() {
  const insets = useSafeAreaInsets();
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

  // Estados para Modal de Edição Direta de Quantidade
  const [editingQuantityProduct, setEditingQuantityProduct] = useState<{ product: Product; currentQty: number } | null>(null);
  const [customQtyText, setCustomQtyText] = useState('');

  const { repeatFrom } = useLocalSearchParams<{ repeatFrom?: string }>();
  const phoneError = newCustomerPhone.length > 0 && !isValidAngolaPhone(newCustomerPhone);

  // Cálculos de Totais e Validação da Caderneta
  const total = cart.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0);
  const initialPaidNum = Number(initialPaidAmount.replace(/\D/g, '')) || 0;
  const isOverpaid = paymentStatus === 'caderneta' && initialPaidNum > total;
  const changeAmount = isOverpaid ? initialPaidNum - total : 0;

  // Refs para temporizadores do Auto Incremento / Decremento no PressIn
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useFocusEffect(
    useCallback(() => {
      productRepo.findAllOrderedByPopularity().then(setProducts);
      customerRepo.findAll().then((all) => setCustomers(all.filter((c) => c.type === 'cliente')));
    }, [])
  );

  useEffect(() => {
    if (!selectedCustomer) {
      setPaymentStatus('pago');
      setInitialPaidAmount('');
    }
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

  function handleVoiceCommand(result: ParsedVoiceResult) {
    // Se não detetou um item/nome de produto
    if (!result.item) {
      Alert.alert('Voz não reconhecida', `Não conseguimos identificar o produto na frase: "${result.rawText}"`);
      return;
    }

    // Pesquisa flexível no catálogo local de produtos
    const searchTerm = result.item.toLowerCase().trim();
    const matchedProduct = products.find(
      (p) =>
        p.name.toLowerCase() === searchTerm ||
        p.name.toLowerCase().includes(searchTerm) ||
        searchTerm.includes(p.name.toLowerCase())
    );

    if (!matchedProduct) {
      Alert.alert(
        'Produto não encontrado',
        `Não encontramos "${result.item}" no teu catálogo. Desejas pesquisar manualmente?`,
        [
          { text: 'Cancelar', style: 'cancel' },
          { text: 'Pesquisar', onPress: () => setSearch(result.item!) },
        ]
      );
      return;
    }

    const qtyToAdd = result.quantidade ?? 1;
    const existingInCart = cart.find((l) => l.productId === matchedProduct.id);
    const currentQty = existingInCart?.quantity ?? 0;
    const newQty = currentQty + qtyToAdd;

    // Validação de Stock em tempo real
    if (matchedProduct.stock !== undefined && newQty > matchedProduct.stock) {
      setInsufficientStockProduct(matchedProduct);
      return;
    }

    // Atualiza o carrinho com o produto e a quantidade extraídos pela voz
    setCart((prev) => {
      if (existingInCart) {
        return prev.map((l) =>
          l.productId === matchedProduct.id ? { ...l, quantity: newQty } : l
        );
      }
      return [
        ...prev,
        {
          productId: matchedProduct.id,
          name: matchedProduct.name,
          unitPrice: matchedProduct.salePrice,
          quantity: qtyToAdd,
        },
      ];
    });
  }

  async function handleEmitir() {
    if (cart.length === 0 || saving || isOverpaid) return;
    setSaving(true);
    try {
      const invoiceId = await invoiceRepo.create({
        customerId: selectedCustomer?.id,
        paymentStatus,
        initialPaidAmount: paymentStatus === 'caderneta' ? initialPaidNum : undefined,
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
        phone: newCustomerPhone.length > 0 ? newCustomerPhone.replace(/\D/g, '') : undefined,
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

  function getIncrement(unit: string): number {
    return FRACTIONABLE_UNITS.includes(unit) ? 0.5 : 1;
  }

  function addOne(product: Product) {
    const existing = cart.find((l) => l.productId === product.id);
    const currentQtyInCart = existing?.quantity ?? 0;
    const increment = getIncrement(product.unit);
    const wouldBeQty = currentQtyInCart + increment;

    if (product.stock !== undefined && wouldBeQty > product.stock) {
      stopAutoChange();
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

    if (line.quantity <= 1) {
      stopAutoChange();
      setCart((prev) => prev.filter((l) => l.productId !== productId));
      setUndoState({ line, timeoutRef: setTimeout(() => setUndoState(null), 5000) });
    } else {
      setCart((prev) => prev.map((l) => (l.productId === productId ? { ...l, quantity: l.quantity - 1 } : l)));
    }
  }

  // --- Lógica de Auto-Incremento e Decremento Contínuo ---
  function startAutoChange(action: () => void) {
    action();
    timerRef.current = setTimeout(() => {
      intervalRef.current = setInterval(() => {
        action();
      }, 120);
    }, 350);
  }

  function stopAutoChange() {
    if (timerRef.current) clearTimeout(timerRef.current);
    if (intervalRef.current) clearInterval(intervalRef.current);
    timerRef.current = null;
    intervalRef.current = null;
  }

  // --- Definição Direta da Quantidade via Modal ---
  function handleSetCustomQuantity() {
    if (!editingQuantityProduct) return;
    const parsed = parseFloat(customQtyText.replace(',', '.'));

    if (isNaN(parsed) || parsed <= 0) {
      setCart((prev) => prev.filter((l) => l.productId !== editingQuantityProduct.product.id));
      setEditingQuantityProduct(null);
      return;
    }

    if (editingQuantityProduct.product.stock !== undefined && parsed > editingQuantityProduct.product.stock) {
      setEditingQuantityProduct(null);
      setInsufficientStockProduct(editingQuantityProduct.product);
      return;
    }

    setCart((prev) => {
      const existing = prev.find((l) => l.productId === editingQuantityProduct.product.id);
      if (existing) {
        return prev.map((l) => (l.productId === editingQuantityProduct.product.id ? { ...l, quantity: parsed } : l));
      }
      return [
        ...prev,
        {
          productId: editingQuantityProduct.product.id,
          name: editingQuantityProduct.product.name,
          unitPrice: editingQuantityProduct.product.salePrice,
          quantity: parsed,
        },
      ];
    });

    setEditingQuantityProduct(null);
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
        style={{ flex: 1, backgroundColor: theme.colors.background }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={[styles.container, { paddingTop: insets.top }]}>
          {/* Cabeçalho */}
          <View style={styles.headerRow}>
            <Pressable
              style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]}
              onPress={() => router.back()}
              hitSlop={12}
            >
              <ArrowLeft size={22} color={theme.colors.onBackground} />
            </Pressable>
            <Text style={styles.textTitle}>Registar Venda</Text>
            <View style={{ width: 40 }} />
          </View>

          {/* Seletor de Cliente / Caderneta */}
          <Pressable
            style={({ pressed }) => [styles.customerSelector, pressed && styles.pressed]}
            onPress={() => setShowCustomerPicker(true)}
          >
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

          {/* Seletor de Tipo de Pagamento */}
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

          {/* Input de Entrada na Caderneta com Validação de Excesso */}
          {selectedCustomer && paymentStatus === 'caderneta' && (
            <View style={styles.partialPayRow}>
              <Text style={styles.partialPayLabel}>Pagou alguma coisa agora? (opcional)</Text>
              <TextInput
                style={[
                  styles.partialPayInput,
                  isOverpaid && { borderColor: theme.colors.error, borderWidth: 1.5 },
                ]}
                placeholder="0 Kz"
                placeholderTextColor={theme.colors.outline}
                keyboardType="numeric"
                value={initialPaidAmount}
                onChangeText={setInitialPaidAmount}
              />
              {isOverpaid && (
                <Text style={styles.overpaidErrorText}>
                  O valor pago é superior ao total ({total.toLocaleString('pt-AO')} Kz). Troco: {changeAmount.toLocaleString('pt-AO')} Kz. Selecione "Pago agora".
                </Text>
              )}
            </View>
          )}

          {/* Lista de Produtos */}
          <FlatList
            keyboardShouldPersistTaps="handled"
            data={filtered}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.list}
            ListEmptyComponent={
              products.length === 0 ? (
                <View style={styles.noProducts}>
                  <View style={styles.noProductsIconCircle}>
                    <Package color={theme.colors.outline} size={36} />
                  </View>
                  <Text style={styles.noProductsTitle}>Ainda não tens produtos</Text>
                  <Text style={styles.noProductsSubtext}>
                    Cadastra o teu primeiro produto para começares a vender.
                  </Text>
                  <Pressable
                    style={({ pressed }) => [styles.noProductsCta, pressed && styles.pressed]}
                    onPress={() => router.push('/(tabs)/estoque/novo')}
                  >
                    <Plus size={20} color={theme.colors.onPrimary} />
                    <Text style={styles.noProductsCtaText}>Criar Primeiro Produto</Text>
                  </Pressable>
                </View>
              ) : search.length > 0 ? (
                <View style={styles.noResults}>
                  <Text style={styles.noResultsText}>Nenhum produto encontrado para "{search}"</Text>
                  <Pressable
                    style={({ pressed }) => [styles.createProductBtn, pressed && styles.pressed]}
                    onPress={() =>
                      router.push({
                        pathname: '/(tabs)/estoque/novo',
                        params: { prefillName: search, returnTo: '/(tabs)/faturas/novo' },
                      })
                    }
                  >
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
                    <Text style={styles.productPrice}>
                      {item.salePrice.toLocaleString('pt-AO')} Kz / {getUnitSuffix(item.unit, 1)}
                    </Text>
                  </Pressable>

                  {line ? (
                    <View style={styles.stepper}>
                      {/* Subtrair com PressIn / PressOut */}
                      <Pressable
                        style={({ pressed }) => [styles.stepperBtn, pressed && styles.pressed]}
                        onPressIn={() => startAutoChange(() => removeOne(item.id))}
                        onPressOut={stopAutoChange}
                      >
                        <Minus color={theme.colors.onPrimary} size={16} />
                      </Pressable>

                      {/* Quantidade Tocável para Digitação Direta */}
                      <Pressable
                        style={styles.stepperValueContainer}
                        onPress={() => {
                          stopAutoChange();
                          setEditingQuantityProduct({ product: item, currentQty: line.quantity });
                          setCustomQtyText(line.quantity.toString());
                        }}
                        hitSlop={8}
                      >
                        <Text style={styles.stepperValue}>{line.quantity}</Text>
                      </Pressable>

                      {/* Adicionar com PressIn / PressOut */}
                      <Pressable
                        style={({ pressed }) => [styles.stepperBtn, pressed && styles.pressed]}
                        onPressIn={() => startAutoChange(() => addOne(item))}
                        onPressOut={stopAutoChange}
                      >
                        <Plus color={theme.colors.onPrimary} size={16} />
                      </Pressable>
                    </View>
                  ) : (
                    <Pressable
                      style={({ pressed }) => [styles.addBtn, pressed && styles.pressed]}
                      onPress={() => addOne(item)}
                    >
                      <Plus color={theme.colors.primary} size={20} />
                    </Pressable>
                  )}
                </View>
              );
            }}
          />

          {/* Rodapé Fixo do Carrinho e Emissão */}
          {cart.length > 0 && (
            <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) }]}>
              <View>
                <Text style={styles.footerLabel}>Total a Pagar</Text>
                <Text style={styles.footerTotal}>{total.toLocaleString('pt-AO')} Kz</Text>
              </View>

              <Pressable
                style={({ pressed }) => [
                  styles.confirmBtn,
                  (saving || isOverpaid) && { opacity: 0.5 },
                  pressed && !saving && !isOverpaid && styles.pressed,
                ]}
                onPress={handleEmitir}
                disabled={saving || isOverpaid}
              >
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

          {/* Modal de Alteração Direta da Quantidade */}
          <Modal visible={!!editingQuantityProduct} transparent animationType="fade">
            <DismissKeyboardView>
              <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
                <Pressable style={styles.pickerOverlay} onPress={() => setEditingQuantityProduct(null)}>
                  <Pressable style={styles.pickerBox} onPress={() => { }}>
                    <Text style={styles.pickerTitle}>Alterar Quantidade</Text>
                    <Text style={styles.modalSubtitle}>{editingQuantityProduct?.product.name}</Text>

                    <TextInput
                      style={styles.customQtyInput}
                      keyboardType="numeric"
                      value={customQtyText}
                      onChangeText={setCustomQtyText}
                      autoFocus
                      selectTextOnFocus
                    />

                    <View style={styles.modalActions}>
                      <Pressable style={styles.modalCancel} onPress={() => setEditingQuantityProduct(null)}>
                        <Text style={styles.modalCancelText}>Cancelar</Text>
                      </Pressable>
                      <Pressable style={styles.modalConfirm} onPress={handleSetCustomQuantity}>
                        <Text style={styles.modalConfirmText}>Confirmar</Text>
                      </Pressable>
                    </View>
                  </Pressable>
                </Pressable>
              </KeyboardAvoidingView>
            </DismissKeyboardView>
          </Modal>

          {/* Modal de Seleção de Cliente */}
          <Modal visible={showCustomerPicker} transparent animationType="slide">
            <DismissKeyboardView>
              <KeyboardAvoidingView
                style={{ flex: 1 }}
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
              >
                <Pressable style={styles.pickerOverlay} onPress={() => setShowCustomerPicker(false)}>
                  <Pressable style={styles.pickerBox} onPress={() => { }}>
                    {!showNewCustomerForm ? (
                      <>
                        <Pressable
                          style={styles.pickerRow}
                          onPress={() => {
                            setSelectedCustomer(null);
                            setShowCustomerPicker(false);
                          }}
                        >
                          <Text style={styles.pickerRowText}>Sem cliente (venda avulsa)</Text>
                        </Pressable>

                        <FlatList
                          keyboardShouldPersistTaps="handled"
                          data={customers}
                          keyExtractor={(item) => item.id}
                          style={{ maxHeight: 260 }}
                          renderItem={({ item }) => (
                            <Pressable
                              style={styles.pickerRow}
                              onPress={() => {
                                setSelectedCustomer(item);
                                setShowCustomerPicker(false);
                              }}
                            >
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
                        <TextInput
                          style={styles.modalInput}
                          value={newCustomerName}
                          onChangeText={setNewCustomerName}
                          autoFocus
                          placeholder="Ex: Maria Manuel"
                          placeholderTextColor={theme.colors.outline}
                        />
                        <Text style={styles.modalLabel}>Telefone (opcional)</Text>
                        <TextInput
                          style={styles.modalInput}
                          keyboardType="phone-pad"
                          value={newCustomerPhone}
                          onChangeText={setNewCustomerPhone}
                          placeholder="9XXXXXXXX"
                          placeholderTextColor={theme.colors.outline}
                        />
                        {phoneError && <Text style={{ color: theme.colors.error, fontSize: 12, marginTop: 4 }}>Número de telefone inválido em Angola</Text>}
                        <View style={styles.modalActions}>
                          <Pressable style={styles.modalCancel} onPress={() => setShowNewCustomerForm(false)}>
                            <Text style={styles.modalCancelText}>Voltar</Text>
                          </Pressable>
                          <Pressable
                            style={[styles.modalConfirm, (!newCustomerName.trim() || creatingCustomer) && { opacity: 0.6 }]}
                            onPress={handleCreateAndSelectCustomer}
                            disabled={!newCustomerName.trim() || creatingCustomer}
                          >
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

          {/* Modal de Aviso de Stock Insuficiente */}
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
                    router.push({pathname: `/(tabs)/estoque/produto/${insufficientStockProduct?.id}` as any, params: {returnTo: '/(tabs)/faturas/novo'}});
                    setInsufficientStockProduct(null);
                  }}
                >
                  <Text style={styles.modalPrimaryBtnText}>Repor Stock Agora</Text>
                </Pressable>

                <Pressable style={styles.modalSecondaryBtn} onPress={() => setShowCallSupplier(true)}>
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
            onClose={() => {
              setShowCallSupplier(false);
              setInsufficientStockProduct(null);
            }}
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
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: theme.colors.surfaceVariant,
    justifyContent: 'center',
    alignItems: 'center',
  },
  textTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: theme.colors.onBackground,
  },
  customerSelector: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.surface,
    marginHorizontal: 16,
    marginBottom: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
  },
  customerSelectorText: {
    flex: 1,
    marginLeft: 10,
    fontSize: 14,
    fontWeight: '600',
    color: theme.colors.onSurface,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 16,
    marginBottom: 12,
    gap: 8,
  },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.surface,
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 44,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
  },
  searchInput: {
    flex: 1,
    marginLeft: 8,
    fontSize: 14,
    color: theme.colors.onSurface,
  },
  paymentRow: {
    flexDirection: 'row',
    marginHorizontal: 16,
    marginBottom: 12,
    gap: 8,
  },
  paymentChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
    gap: 6,
  },
  paymentChipActive: {
    backgroundColor: theme.colors.primary,
    borderColor: theme.colors.primary,
  },
  paymentChipActiveCaderneta: {
    backgroundColor: theme.colors.tertiary ?? theme.colors.primary,
    borderColor: theme.colors.tertiary ?? theme.colors.primary,
  },
  paymentChipText: {
    fontSize: 13,
    fontWeight: '600',
    color: theme.colors.onSurface,
  },
  paymentChipTextActive: {
    color: theme.colors.onPrimary,
  },
  partialPayRow: {
    marginHorizontal: 16,
    marginBottom: 12,
  },
  partialPayLabel: {
    fontSize: 12,
    color: theme.colors.outline,
    marginBottom: 4,
  },
  partialPayInput: {
    backgroundColor: theme.colors.surface,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 14,
    color: theme.colors.onSurface,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
  },
  overpaidErrorText: {
    color: theme.colors.error,
    fontSize: 12,
    marginTop: 4,
  },
  list: {
    paddingHorizontal: 16,
    paddingBottom: 100,
  },
  productRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.surface,
    padding: 12,
    borderRadius: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
  },
  productThumb: {
    width: 48,
    height: 48,
    borderRadius: 8,
    marginRight: 12,
  },
  productThumbPlaceholder: {
    width: 48,
    height: 48,
    borderRadius: 8,
    backgroundColor: theme.colors.surfaceVariant,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  productInfo: {
    flex: 1,
  },
  productName: {
    fontSize: 15,
    fontWeight: '600',
    color: theme.colors.onSurface,
  },
  productPrice: {
    fontSize: 13,
    color: theme.colors.outline,
    marginTop: 2,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.surfaceVariant,
    borderRadius: 8,
    padding: 4,
  },
  stepperBtn: {
    width: 28,
    height: 28,
    borderRadius: 6,
    backgroundColor: theme.colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  stepperValueContainer: {
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  stepperValue: {
    fontSize: 14,
    fontWeight: 'bold',
    color: theme.colors.onSurface,
    textDecorationLine: 'underline',
  },
  addBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: theme.colors.surfaceVariant,
    justifyContent: 'center',
    alignItems: 'center',
  },
  pressed: {
    opacity: 0.7,
  },
  footer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: theme.colors.surface,
    borderTopWidth: 1,
    borderTopColor: theme.colors.outlineVariant,
    paddingHorizontal: 16,
    paddingTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  footerLabel: {
    fontSize: 12,
    color: theme.colors.outline,
  },
  footerTotal: {
    fontSize: 18,
    fontWeight: 'bold',
    color: theme.colors.primary,
  },
  confirmBtn: {
    backgroundColor: theme.colors.primary,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 10,
  },
  confirmText: {
    color: theme.colors.onPrimary,
    fontWeight: 'bold',
    fontSize: 15,
  },
  noProducts: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
  },
  noProductsIconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: theme.colors.surfaceVariant,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
  noProductsTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: theme.colors.onSurface,
  },
  noProductsSubtext: {
    fontSize: 13,
    color: theme.colors.outline,
    textAlign: 'center',
    marginHorizontal: 32,
    marginTop: 4,
    marginBottom: 16,
  },
  noProductsCta: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.primary,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 8,
    gap: 6,
  },
  noProductsCtaText: {
    color: theme.colors.onPrimary,
    fontWeight: '600',
  },
  noResults: {
    alignItems: 'center',
    paddingVertical: 24,
  },
  noResultsText: {
    color: theme.colors.outline,
    fontSize: 14,
    marginBottom: 12,
  },
  createProductBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  createProductBtnText: {
    color: theme.colors.primary,
    fontWeight: '600',
  },
  pickerOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  pickerBox: {
    backgroundColor: theme.colors.surface,
    borderRadius: 16,
    padding: 16,
    elevation: 5,
  },
  pickerTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: theme.colors.onSurface,
  },
  pickerRow: {
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.outlineVariant,
  },
  pickerRowText: {
    fontSize: 15,
    color: theme.colors.onSurface,
  },
  newCustomerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    gap: 8,
  },
  newCustomerBtnText: {
    color: theme.colors.primary,
    fontWeight: '600',
  },
  pickerClose: {
    alignItems: 'center',
    paddingVertical: 12,
    marginTop: 8,
  },
  pickerCloseText: {
    color: theme.colors.outline,
    fontWeight: '600',
  },
  newCustomerForm: {
    gap: 8,
  },
  modalLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: theme.colors.onSurface,
    marginTop: 6,
  },
  modalSubtitle: {
    fontSize: 13,
    color: theme.colors.outline,
    marginTop: 4,
    marginBottom: 12,
  },
  customQtyInput: {
    backgroundColor: theme.colors.surfaceVariant,
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 10,
    fontSize: 22,
    fontWeight: 'bold',
    color: theme.colors.onSurface,
    textAlign: 'center',
    marginVertical: 12,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
  },
  modalInput: {
    backgroundColor: theme.colors.surfaceVariant,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: theme.colors.onSurface,
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 12,
    marginTop: 16,
  },
  modalCancel: {
    paddingVertical: 10,
    paddingHorizontal: 16,
  },
  modalCancelText: {
    color: theme.colors.outline,
    fontWeight: '600',
  },
  modalConfirm: {
    backgroundColor: theme.colors.primary,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
  },
  modalConfirmText: {
    color: theme.colors.onPrimary,
    fontWeight: 'bold',
  },
  insufficientHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  modalPrimaryBtn: {
    backgroundColor: theme.colors.primary,
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
    marginBottom: 8,
  },
  modalPrimaryBtnText: {
    color: theme.colors.onPrimary,
    fontWeight: 'bold',
  },
  modalSecondaryBtn: {
    backgroundColor: theme.colors.surfaceVariant,
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  modalSecondaryBtnText: {
    color: theme.colors.onSurface,
    fontWeight: '600',
  },
});