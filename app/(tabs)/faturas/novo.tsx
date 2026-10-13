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
  ScrollView,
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

  // Validações rigorosas para Angola
  const nameError = newCustomerName.length > 0 && !/^[A-Za-zÀ-ÿ\s]+$/.test(newCustomerName);
  const phoneError = newCustomerPhone.length > 0 && !isValidAngolaPhone(newCustomerPhone);

  // Cálculos de Totais e Validação da Caderneta
  const total = cart.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0);
  const initialPaidNum = Number(initialPaidAmount.replace(/\D/g, '')) || 0;
  const isOverpaid = paymentStatus === 'caderneta' && initialPaidNum > total;
  const changeAmount = isOverpaid ? initialPaidNum - total : 0;

  // Refs para temporizadores do Auto Incremento / Decremento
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
    if (!result.item) {
      Alert.alert('Voz não reconhecida', `Não conseguimos identificar o produto na frase: "${result.rawText}"`);
      return;
    }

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

    if (matchedProduct.stock !== undefined && newQty > matchedProduct.stock) {
      setInsufficientStockProduct(matchedProduct);
      return;
    }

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
    if (!newCustomerName.trim() || creatingCustomer || nameError || phoneError) return;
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
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: theme.colors.background }}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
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

        <ScrollView
          contentContainerStyle={{ paddingBottom: 120 }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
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

          {/* Input de Entrada na Caderneta (Estreitamente numérico e sem letras) */}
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
                onChangeText={(text) => {
                  // Remove tudo o que não for número no valor da caderneta
                  const digits = text.replace(/\D/g, '');
                  setInitialPaidAmount(digits);
                }}
              />
              {isOverpaid && (
                <Text style={styles.overpaidErrorText}>
                  O valor pago é superior ao total ({total.toLocaleString('pt-AO')} Kz). Troco: {changeAmount.toLocaleString('pt-AO')} Kz. Selecione "Pago agora".
                </Text>
              )}
            </View>
          )}

          {/* Lista de Produtos */}
          <View style={{ paddingHorizontal: 16 }}>
            {filtered.length === 0 ? (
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
            ) : (
              filtered.map((item) => {
                const line = cart.find((l) => l.productId === item.id);
                return (
                  <View key={item.id} style={styles.productRow}>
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
                      <Text style={styles.productStockText}>
                        Stock: {item.stock} {getUnitSuffix(item.unit, item.stock)}
                      </Text>
                    </Pressable>

                    {line ? (
                      <View style={styles.stepper}>
                        <Pressable
                          style={({ pressed }) => [styles.stepperBtn, pressed && styles.pressed]}
                          onPressIn={() => startAutoChange(() => removeOne(item.id))}
                          onPressOut={stopAutoChange}
                        >
                          <Minus color={theme.colors.onPrimary} size={16} />
                        </Pressable>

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
              })
            )}
          </View>
        </ScrollView>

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
                <Pressable style={styles.pickerBox} onPress={(e) => e.stopPropagation()}>
                  <Text style={styles.pickerTitle}>Alterar Quantidade</Text>
                  <Text style={styles.modalSubtitle}>{editingQuantityProduct?.product.name}</Text>

                  <TextInput
                    style={styles.customQtyInput}
                    keyboardType="numeric"
                    value={customQtyText}
                    onChangeText={(text) => setCustomQtyText(text.replace(/[^0-9.,]/g, ''))}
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

        {/* Modal de Seleção/Cadastro de Cliente (Centralizado na Ecrã) */}
        <Modal visible={showCustomerPicker} transparent animationType="fade">
          <DismissKeyboardView>
            <Pressable style={styles.pickerOverlayCenter} onPress={() => setShowCustomerPicker(false)}>
              <KeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                style={styles.centerContainer}
              >
                <Pressable style={styles.pickerBoxCenter} onPress={(e) => e.stopPropagation()}>
                  {!showNewCustomerForm ? (
                    <>
                      <Text style={styles.pickerTitle}>Selecionar Cliente</Text>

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
                        style={{ maxHeight: 220 }}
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
                      <Text style={styles.pickerTitle}>Novo Cliente</Text>

                      <Text style={styles.modalLabel}>Nome do cliente</Text>
                      <TextInput
                        style={[styles.modalInput, nameError && { borderColor: theme.colors.error, borderWidth: 1.5 }]}
                        value={newCustomerName}
                        onChangeText={(text) => {
                          // Remove números e símbolos, permitindo apenas letras e espaços
                          const cleanName = text.replace(/[^A-Za-zÀ-ÿ\s]/g, '');
                          setNewCustomerName(cleanName);
                        }}
                        autoFocus
                        placeholder="Ex: Maria Manuel"
                        placeholderTextColor={theme.colors.outline}
                      />
                      {nameError && <Text style={styles.errorText}>O nome deve conter apenas letras</Text>}

                      <Text style={styles.modalLabel}>Telefone</Text>
                      <TextInput
                        style={[styles.modalInput, phoneError && { borderColor: theme.colors.error, borderWidth: 1.5 }]}
                        keyboardType="phone-pad"
                        value={newCustomerPhone}
                        onChangeText={(text) => {
                          // Remove tudo o que não for número
                          const digits = text.replace(/\D/g, '');

                          // Se já houver dígitos, garante que o primeiro seja estritamente '9'
                          if (digits.length > 0 && digits[0] !== '9') {
                            return; // Ignora se tentar colocar um número que não comece por 9
                          }

                          setNewCustomerPhone(digits);
                        }}
                        placeholder="9XXXXXXXX"
                        placeholderTextColor={theme.colors.outline}
                        maxLength={9}
                      />
                      {phoneError && <Text style={styles.errorText}>Deve começar com 9 e ter exatamente 9 dígitos</Text>}

                      <View style={styles.modalActions}>
                        <Pressable style={styles.modalCancel} onPress={() => setShowNewCustomerForm(false)}>
                          <Text style={styles.modalCancelText}>Voltar</Text>
                        </Pressable>
                        <Pressable
                          style={[
                            styles.modalConfirm,
                            (!newCustomerName.trim() || nameError || phoneError || creatingCustomer) && { opacity: 0.6 },
                          ]}
                          onPress={handleCreateAndSelectCustomer}
                          disabled={!newCustomerName.trim() || nameError || phoneError || creatingCustomer}
                        >
                          <Text style={styles.modalConfirmText}>{creatingCustomer ? 'A criar...' : 'Criar e Selecionar'}</Text>
                        </Pressable>
                      </View>
                    </View>
                  )}
                </Pressable>
              </KeyboardAvoidingView>
            </Pressable>
          </DismissKeyboardView>
        </Modal>

        {/* Modal de Aviso de Stock Insuficiente */}
        <Modal visible={!!insufficientStockProduct} transparent animationType="fade">
          <Pressable style={styles.pickerOverlay} onPress={() => setInsufficientStockProduct(null)}>
            <Pressable style={styles.pickerBox} onPress={(e) => e.stopPropagation()}>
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
                  router.push({
                    pathname: `/(tabs)/estoque/produto/${insufficientStockProduct?.id}` as any,
                    params: { returnTo: '/(tabs)/faturas/novo' },
                  });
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
    paddingBottom: 12,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: theme.colors.surfaceContainerLow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: theme.colors.onBackground,
  },
  customerSelector: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.surfaceContainerLow,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginHorizontal: 16,
    marginBottom: 12,
    gap: 10,
  },
  customerSelectorText: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
    color: theme.colors.onSurface,
  },
  header: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    gap: 10,
    marginBottom: 12,
  },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.surfaceContainerLow,
    borderRadius: 14,
    paddingHorizontal: 12,
    height: 44,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: theme.colors.onSurface,
  },
  paymentRow: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    gap: 8,
    marginBottom: 12,
  },
  paymentChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.surfaceContainerLow,
    borderRadius: 12,
    paddingVertical: 10,
    gap: 6,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
  },
  paymentChipActive: {
    backgroundColor: theme.colors.primary,
    borderColor: theme.colors.primary,
  },
  paymentChipActiveCaderneta: {
    backgroundColor: theme.colors.tertiary,
    borderColor: theme.colors.tertiary,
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
    paddingHorizontal: 16,
    marginBottom: 12,
  },
  partialPayLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: theme.colors.onSurfaceVariant,
    marginBottom: 4,
  },
  partialPayInput: {
    backgroundColor: theme.colors.surfaceContainerLow,
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 44,
    fontSize: 15,
    color: theme.colors.onSurface,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
  },
  overpaidErrorText: {
    color: theme.colors.error,
    fontSize: 11,
    marginTop: 4,
  },
  productRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.surfaceContainerLowest,
    borderRadius: 14,
    padding: 10,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
    gap: 10,
  },
  productThumb: {
    width: 44,
    height: 44,
    borderRadius: 10,
  },
  productThumbPlaceholder: {
    width: 44,
    height: 44,
    borderRadius: 10,
    backgroundColor: theme.colors.surfaceContainerLow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  productInfo: {
    flex: 1,
  },
  productName: {
    fontSize: 14,
    fontWeight: '600',
    color: theme.colors.onSurface,
  },
  productPrice: {
    fontSize: 12,
    color: theme.colors.onSurfaceVariant,
    marginTop: 2,
  },
  productStockText: {
    fontSize: 11,
    color: theme.colors.outline,
    marginTop: 1,
  },
  addBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: theme.colors.surfaceContainerLow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.primary,
    borderRadius: 18,
    overflow: 'hidden',
  },
  stepperBtn: {
    width: 32,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperValueContainer: {
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperValue: {
    fontSize: 13,
    fontWeight: '700',
    color: theme.colors.onPrimary,
  },
  footer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: theme.colors.surfaceContainerLowest,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: theme.colors.outlineVariant,
    elevation: 8,
  },
  footerLabel: {
    fontSize: 11,
    color: theme.colors.onSurfaceVariant,
    fontWeight: '600',
  },
  footerTotal: {
    fontSize: 18,
    fontWeight: '800',
    color: theme.colors.onBackground,
  },
  confirmBtn: {
    backgroundColor: theme.colors.primary,
    borderRadius: 22,
    paddingHorizontal: 24,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmText: {
    color: theme.colors.onPrimary,
    fontSize: 14,
    fontWeight: '700',
  },
  noProducts: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
    paddingHorizontal: 20,
    gap: 8,
  },
  noProductsIconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: theme.colors.surfaceContainerLow,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  noProductsTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: theme.colors.onSurface,
  },
  noProductsSubtext: {
    fontSize: 13,
    color: theme.colors.onSurfaceVariant,
    textAlign: 'center',
    marginBottom: 8,
  },
  noProductsCta: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.primary,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 14,
    gap: 8,
  },
  noProductsCtaText: {
    color: theme.colors.onPrimary,
    fontSize: 14,
    fontWeight: '700',
  },
  noResults: {
    padding: 20,
    alignItems: 'center',
    gap: 10,
  },
  noResultsText: {
    fontSize: 13,
    color: theme.colors.onSurfaceVariant,
    textAlign: 'center',
  },
  createProductBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: theme.colors.surfaceContainerLow,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
  },
  createProductBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: theme.colors.primary,
  },
  pickerOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  pickerBox: {
    backgroundColor: theme.colors.surfaceContainerLowest,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    maxHeight: '85%',
  },
  pickerTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: theme.colors.onSurface,
    marginBottom: 12,
  },
  modalSubtitle: {
    fontSize: 13,
    color: theme.colors.onSurfaceVariant,
    marginBottom: 14,
  },
  pickerRow: {
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.outlineVariant,
  },
  pickerRowText: {
    fontSize: 15,
    color: theme.colors.onSurface,
    fontWeight: '500',
  },
  newCustomerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 16,
    justifyContent: 'center',
  },
  newCustomerBtnText: {
    fontSize: 14,
    fontWeight: '600',
    color: theme.colors.primary,
  },
  pickerClose: {
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 4,
  },
  pickerCloseText: {
    fontSize: 14,
    fontWeight: '600',
    color: theme.colors.outline,
  },
  newCustomerForm: {
    gap: 8,
  },
  modalLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: theme.colors.onSurfaceVariant,
    marginTop: 6,
  },
  modalInput: {
    backgroundColor: theme.colors.surfaceContainerLow,
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 44,
    fontSize: 15,
    color: theme.colors.onSurface,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
  },
  errorText: {
    color: theme.colors.error,
    fontSize: 11,
    marginTop: 2,
  },
  modalActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
  },
  modalCancel: {
    flex: 1,
    backgroundColor: theme.colors.surfaceContainerLow,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  modalCancelText: {
    fontSize: 14,
    fontWeight: '600',
    color: theme.colors.onSurfaceVariant,
  },
  modalConfirm: {
    flex: 1,
    backgroundColor: theme.colors.primary,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  modalConfirmText: {
    fontSize: 14,
    fontWeight: '600',
    color: theme.colors.onPrimary,
  },
  customQtyInput: {
    backgroundColor: theme.colors.surfaceContainerLow,
    borderRadius: 12,
    paddingHorizontal: 16,
    height: 48,
    fontSize: 18,
    fontWeight: '700',
    color: theme.colors.onSurface,
    textAlign: 'center',
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
    marginBottom: 8,
  },
  insufficientHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  modalPrimaryBtn: {
    backgroundColor: theme.colors.primary,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    marginBottom: 8,
  },
  modalPrimaryBtnText: {
    color: theme.colors.onPrimary,
    fontSize: 14,
    fontWeight: '700',
  },
  modalSecondaryBtn: {
    backgroundColor: theme.colors.surfaceContainerLow,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    marginBottom: 4,
  },
  modalSecondaryBtnText: {
    color: theme.colors.onSurface,
    fontSize: 14,
    fontWeight: '600',
  },
  pressed: {
    opacity: 0.85,
  },
  pickerOverlayCenter: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  centerContainer: {
    width: '100%',
    maxWidth: 360,
    alignItems: 'center',
  },
  pickerBoxCenter: {
    width: '100%',
    backgroundColor: theme.colors.surfaceContainerLowest,
    borderRadius: 20,
    padding: 20,
    elevation: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 10,
  },
});