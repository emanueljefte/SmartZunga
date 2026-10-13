import { AlertConfig, AppAlertModal } from '@/src/components/AppAlertModal';
import { DismissKeyboardView } from '@/src/components/DismissKeyboardView';
import { Skeleton } from '@/src/components/Skeleton';
import { ENTRADA_REASONS, SAIDA_REASONS } from '@/src/constants/movement-reasons';
import { theme } from '@/src/constants/theme';
import { getPriceLabel, getUnitSuffix } from '@/src/constants/unit-labels';
import { db } from '@/src/db/client';
import { CustomerRepository } from '@/src/repositories/customer.repository';
import { InventoryRepository } from '@/src/repositories/inventory.repository';
import { ProductSupplierRepository } from '@/src/repositories/product-supplier.repository';
import { ProductRepository } from '@/src/repositories/product.repository';
import { getSettingValue } from '@/src/repositories/settings.repository';
import { isValidAngolaPhone, isValidProductName } from '@/src/utils/validation';
import * as Print from 'expo-print';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import * as Sharing from 'expo-sharing';
import {
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  Calculator,
  Check,
  FileDown,
  Minus,
  Pencil,
  Phone,
  Plus,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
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

const productRepo = new ProductRepository(db);
const inventoryRepo = new InventoryRepository(db);
const customerRepo = new CustomerRepository(db);
const productSupplierRepo = new ProductSupplierRepository(db);

type Product = { id: string; name: string; unit: string; salePrice: number };
type Movement = {
  id: string;
  type: 'entrada' | 'saida' | 'ajuste' | null;
  quantity: number;
  reason: string | null;
  createdAt: Date;
};
type Supplier = { id: string; name: string; phone: string | null };

type LastPurchase = {
  productName: string;
  quantity: number;
  unit: string;
  unitCost: number;
  total: number;
  date: Date;
};

export default function ProdutoDetalhe() {
  const { id, returnTo } = useLocalSearchParams<{ id: string; returnTo: string; }>();
  const [product, setProduct] = useState<Product | null>(null);
  const [movements, setMovements] = useState<Movement[]>([]);
  const [stock, setStock] = useState(0);
  const [modalType, setModalType] = useState<'entrada' | 'saida' | null>(null);
  const [amount, setAmount] = useState('');
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [allSuppliers, setAllSuppliers] = useState<Supplier[]>([]);
  const [showSupplierPicker, setShowSupplierPicker] = useState(false);
  
  const [reasonCategory, setReasonCategory] = useState<string>('');
  
  const [unitCost, setUnitCost] = useState('');
  const [showNewSupplierForm, setShowNewSupplierForm] = useState(false);
  const [newSupplierName, setNewSupplierName] = useState('');
  const [newSupplierPhone, setNewSupplierPhone] = useState('');
  const [creatingSupplier, setCreatingSupplier] = useState(false);

  const [totalQuantityReceived, setTotalQuantityReceived] = useState('');
  const [totalPaid, setTotalPaid] = useState('');
  const [showHelper, setShowHelper] = useState(false);
  const [helperPackages, setHelperPackages] = useState('');
  const [helperUnitsEach, setHelperUnitsEach] = useState('');
  const [lastPurchase, setLastPurchase] = useState<LastPurchase | null>(null);
  const [showPurchaseReceiptPrompt, setShowPurchaseReceiptPrompt] = useState(false);
  const [generatingReceipt, setGeneratingReceipt] = useState(false);

  const [alertConfig, setAlertConfig] = useState<AlertConfig>({
    visible: false,
    title: '',
    message: '',
  });

  const showAlert = (
    title: string,
    message: string,
    type: 'success' | 'warning' | 'danger' | 'info' = 'info',
    confirmText = 'OK',
    onConfirm?: () => void,
    showCancel = false,
    onCancel?: () => void
  ) => {
    setAlertConfig({
      visible: true,
      title,
      message,
      type,
      showCancel,
      confirmText,
      onConfirm: () => {
        setAlertConfig((prev) => ({ ...prev, visible: false }));
        if (onConfirm) onConfirm();
      },
      onCancel: () => {
        setAlertConfig((prev) => ({ ...prev, visible: false }));
        if (onCancel) onCancel();
      },
    });
  };

  const selectedSupplierForReceipt = suppliers[0] ?? null;

  const reasons = modalType === 'entrada' ? ENTRADA_REASONS : SAIDA_REASONS;

  // Validações estritas para o fornecedor:
  const supplierNameError = newSupplierName.trim().length > 0 && !isValidProductName(newSupplierName);
  
  // Telefone deve ter exatamente 9 dígitos e começar por 9 (usando a tua função de validação ou regra rigorosa)
  const cleanPhone = newSupplierPhone.replace(/\D/g, '');
  const phoneError = cleanPhone.length > 0 && (!isValidAngolaPhone(cleanPhone) || cleanPhone.length !== 9 || !cleanPhone.startsWith('9'));

  const calculatedUnitCost =
    Number(totalQuantityReceived) > 0 && Number(totalPaid) > 0
      ? Number(totalPaid) / Number(totalQuantityReceived)
      : 0;

  useFocusEffect(
    useCallback(() => {
      load();
    }, [id])
  );

  useEffect(() => {
    setReasonCategory('');
    setUnitCost('');
  }, [modalType]);

  useEffect(() => {
    if (!showSupplierPicker) {
      setShowNewSupplierForm(false);
      setNewSupplierName('');
      setNewSupplierPhone('');
    }
  }, [showSupplierPicker]);

  useEffect(() => {
    const packages = Number(helperPackages);
    const each = Number(helperUnitsEach);
    if (packages > 0 && each > 0) {
      setTotalQuantityReceived(String(packages * each));
    }
  }, [helperPackages, helperUnitsEach]);

  async function load() {
    const [p, movs, currentStock, linkedSuppliers] = await Promise.all([
      productRepo.findById(id),
      inventoryRepo.getMovementsByProduct(id),
      inventoryRepo.getCurrentStock(id),
      productSupplierRepo.getSuppliersForProduct(id),
    ]);
    setProduct(p);
    setMovements(movs.reverse());
    setStock(currentStock);
    setSuppliers(linkedSuppliers);
  }

  async function openSupplierPicker() {
    const all = await customerRepo.findAll();
    const fornecedores = all.filter((c) => c.type === 'fornecedor');
    setAllSuppliers(fornecedores.filter((f) => !suppliers.some((s) => s.id === f.id)));
    setShowSupplierPicker(true);
  }

  async function handleCreateAndLinkSupplier() {
    if (!newSupplierName.trim() || supplierNameError || creatingSupplier || phoneError) return;
    setCreatingSupplier(true);

    try {
      const supplierId = await customerRepo.create({
        type: 'fornecedor',
        name: newSupplierName.trim(),
        phone: cleanPhone,
      });

      await productSupplierRepo.link(id, supplierId);

      setNewSupplierName('');
      setNewSupplierPhone('');
      setShowNewSupplierForm(false);
      setShowSupplierPicker(false);
      load();
    } catch {
      showAlert('Erro', 'Não foi possível criar o fornecedor.', 'danger');
    } finally {
      setCreatingSupplier(false);
    }
  }

  async function handleLinkSupplier(supplier: Supplier) {
    await productSupplierRepo.link(id, supplier.id);
    setShowSupplierPicker(false);
    load();
  }

  async function handleUnlinkSupplier(supplierId: string) {
    await productSupplierRepo.unlink(id, supplierId);
    load();
  }

  async function confirmMovement() {
    if (!modalType || !reasonCategory) return;

    let quantity: number;
    let unitCostValue: number | undefined;

    if (modalType === 'entrada' && reasonCategory === 'compra') {
      quantity = Number(totalQuantityReceived);
      unitCostValue = calculatedUnitCost;
    } else {
      quantity = Number(amount);
      unitCostValue =
        modalType === 'entrada' && reasonCategory === 'compra'
          ? Number(unitCost) || undefined
          : undefined;
    }

    if (quantity <= 0) return;

    await inventoryRepo.addMovement({
      productId: id,
      type: modalType,
      quantity,
      reasonCategory,
      reason: reasons.find((r) => r.key === reasonCategory)?.label,
      unitCost: unitCostValue,
    });

    const totalPaidAmount = unitCostValue ? unitCostValue * quantity : 0;

    if (modalType === 'entrada' && reasonCategory === 'compra' && totalPaidAmount > 0) {
      setLastPurchase({
        productName: product!.name,
        quantity,
        unit: product!.unit,
        unitCost: unitCostValue!,
        total: totalPaidAmount,
        date: new Date(),
      });
      setShowPurchaseReceiptPrompt(true);
    }

    setAmount('');
    setReasonCategory('');
    setUnitCost('');
    setTotalQuantityReceived('');
    setTotalPaid('');
    setHelperPackages('');
    setHelperUnitsEach('');
    setShowHelper(false);
    setModalType(null);

    load();
  }

  function handleDelete() {
    showAlert(
      'Eliminar produto',
      `Tens a certeza que queres eliminar "${product!.name}"? O histórico de faturas já emitidas não é afetado, mas o produto deixa de aparecer no stock.`,
      'danger',
      'Eliminar',
      async () => {
        try {
          await productRepo.softDelete(id);
          router.dismissTo('/(tabs)/estoque');
        } catch {
          showAlert('Erro', 'Não foi possível eliminar o produto.', 'danger');
        }
      },
      true
    );
  }

  async function handleExportReceiptPDF() {
    if (!lastPurchase) return;
    setGeneratingReceipt(true);
    try {
      const businessName = (await getSettingValue('business_name')) ?? 'SmartZunga';
      const supplierName = selectedSupplierForReceipt?.name ?? 'Fornecedor';

      const html = `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8">
          <style>
            body { font-family: 'Helvetica', sans-serif; padding: 20px; color: #1c1b1b; }
            .header { text-align: center; margin-bottom: 20px; }
            .title { font-size: 20px; font-weight: bold; margin: 0; color: #a63b00; }
            .subtitle { font-size: 14px; color: #594138; margin-top: 4px; }
            .divider { border-top: 2px dashed #8d7166; margin: 15px 0; }
            .row { display: flex; justify-content: space-between; padding: 6px 0; }
            .total-row { font-size: 18px; font-weight: bold; text-align: right; margin-top: 10px; }
            .footer { text-align: center; font-size: 12px; color: #8d7166; margin-top: 30px; }
          </style>
        </head>
        <body>
          <div class="header">
            <div class="title">${businessName}</div>
            <div class="subtitle">Comprovativo de Compra</div>
            <div class="subtitle">${lastPurchase.date.toLocaleDateString('pt-AO', {
              day: '2-digit',
              month: 'long',
              year: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
            })}</div>
          </div>
          <div class="divider"></div>
          <div class="row"><span>Fornecedor</span><span>${supplierName}</span></div>
          <div class="row"><span>Produto</span><span>${lastPurchase.productName}</span></div>
          <div class="row"><span>Quantidade</span><span>${lastPurchase.quantity} ${lastPurchase.unit}</span></div>
          <div class="row"><span>Preço unitário</span><span>${lastPurchase.unitCost.toLocaleString(
            'pt-AO'
          )} Kz</span></div>
          <div class="divider"></div>
          <div class="total-row">Total pago: ${lastPurchase.total.toLocaleString(
            'pt-AO'
          )} Kz</div>
          <div class="footer"><p>Documento gerado via SmartZunga</p></div>
        </body>
      </html>
    `;
      const { uri } = await Print.printToFileAsync({ html });
      await Sharing.shareAsync(uri, { UTI: '.pdf', mimeType: 'application/pdf' });
    } catch {
      showAlert('Erro', 'Não foi possível gerar o PDF.', 'danger');
    } finally {
      setGeneratingReceipt(false);
    }
  }

  const isFormInvalid =
    !reasonCategory ||
    (modalType === 'entrada' && reasonCategory === 'compra'
      ? !totalQuantityReceived ||
        !totalPaid ||
        Number(totalQuantityReceived) <= 0 ||
        Number(totalPaid) <= 0
      : !amount || Number(amount) <= 0);

  if (!product) {
    return (
      <View style={styles.container}>
        <View style={styles.header}>
          <Skeleton width={40} height={40} borderRadius={20} />
          <Skeleton width={150} height={18} borderRadius={4} />
          <View style={{ width: 40 }} />
        </View>
        <View style={styles.content}>
          <Skeleton width="100%" height={100} borderRadius={16} style={{ marginBottom: 16 }} />
          <Skeleton width="100%" height={56} borderRadius={12} style={{ marginBottom: 20 }} />
          <Skeleton width={100} height={14} borderRadius={4} style={{ marginBottom: 10 }} />
          <Skeleton width="100%" height={44} borderRadius={12} />
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Pressable style={styles.backBtn} onPress={() => {
          if (returnTo) {
            router.replace(returnTo as any)
          } else {
            router.back()
          } 
        }} hitSlop={12}>
          <ArrowLeft size={22} color={theme.colors.onBackground} />
        </Pressable>
        <Text style={styles.headerTitle} numberOfLines={1}>
          {product.name}
        </Text>
        <View style={{ flexDirection: 'row' }}>
          <Pressable
            style={styles.editBtn}
            onPress={() => router.push(`/(tabs)/estoque/produto/editar?id=${id}`)}
            hitSlop={12}
          >
            <Pencil size={20} color={theme.colors.primary} />
          </Pressable>
          <Pressable
            style={({ pressed }) => [styles.iconBtn, styles.deleteBtn, pressed && styles.btnPressed]}
            onPress={handleDelete}
            hitSlop={12}
          >
            <Trash2 size={20} color={theme.colors.error} />
          </Pressable>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {/* Card do Stock Atual */}
        <View style={styles.stockCard}>
          <Text style={styles.stockLabel}>Stock Atual</Text>
          <Text style={styles.stockValue}>
            {stock} <Text style={styles.unitText}>{getUnitSuffix(product.unit, stock)}</Text>
          </Text>
          <Text style={styles.priceLabel}>
            {getPriceLabel(product.unit)}: {product.salePrice.toLocaleString('pt-AO')} Kz
          </Text>
        </View>

        {/* Botões de Ação Rápida */}
        <View style={styles.actionRow}>
          <Pressable
            style={[styles.actionBtn, styles.actionEntrada]}
            onPress={() => {
              setModalType('entrada');
              setReasonCategory('');
            }}
          >
            <Plus color={theme.colors.onPrimary} size={20} />
            <Text style={styles.actionTextEntrada}>Adicionar Stock</Text>
          </Pressable>

          <Pressable
            style={[styles.actionBtn, styles.actionSaida]}
            onPress={() => {
              setModalType('saida');
              setReasonCategory('');
            }}
          >
            <Minus color={theme.colors.onPrimaryContainer} size={20} />
            <Text style={styles.actionTextSaida}>Retirar do Stock</Text>
          </Pressable>
        </View>

        {/* Secção de Fornecedores Vinculados */}
        <View style={styles.sectionCard}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Fornecedores</Text>
            <Pressable style={styles.addSupplierBtn} onPress={openSupplierPicker}>
              <UserPlus color={theme.colors.primary} size={18} />
              <Text style={styles.addSupplierText}>Vincular</Text>
            </Pressable>
          </View>

          {suppliers.length === 0 ? (
            <Text style={styles.emptyText}>Nenhum fornecedor vinculado a este produto.</Text>
          ) : (
            suppliers.map((s) => (
              <View key={s.id} style={styles.supplierRow}>
                <View style={styles.supplierInfo}>
                  <Text style={styles.supplierName}>{s.name}</Text>
                  {s.phone && (
                    <View style={styles.phoneRow}>
                      <Phone size={12} color={theme.colors.onSurfaceVariant} />
                      <Text style={styles.supplierPhone}>{s.phone}</Text>
                    </View>
                  )}
                </View>

                <Pressable
                  style={styles.unlinkBtn}
                  onPress={() => handleUnlinkSupplier(s.id)}
                  hitSlop={8}
                >
                  <X color={theme.colors.error} size={18} />
                </Pressable>
              </View>
            ))
          )}
        </View>

        {/* Histórico de Movimentações */}
        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>Histórico de Movimentos</Text>

          {movements.length === 0 ? (
            <Text style={styles.emptyText}>Ainda não existem movimentos registados.</Text>
          ) : (
            movements.map((item) => (
              <View key={item.id} style={styles.movRow}>
                <View style={styles.movLeft}>
                  <View
                    style={[
                      styles.movIconCircle,
                      item.type === 'saida' ? styles.movIconSaida : styles.movIconEntrada,
                    ]}
                  >
                    {item.type === 'saida' ? (
                      <ArrowUpRight size={18} color={theme.colors.error} />
                    ) : (
                      <ArrowDownLeft size={18} color="#2e7d32" />
                    )}
                  </View>
                  <View>
                    <Text style={styles.movReason}>
                      {item.reason ? item.reason : item.type === 'entrada' ? 'Entrada' : 'Saída'}
                    </Text>
                    <Text style={styles.movDate}>
                      {new Date(item.createdAt).toLocaleDateString('pt-AO', {
                        day: '2-digit',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </Text>
                  </View>
                </View>

                <Text
                  style={[
                    styles.movQty,
                    item.type === 'saida' ? styles.movQtyOut : styles.movQtyIn,
                  ]}
                >
                  {item.type === 'saida' ? '-' : '+'}{item.quantity}
                </Text>
              </View>
            ))
          )}
        </View>
      </ScrollView>

      {/* Modal de Entrada / Saída */}
      <Modal visible={modalType !== null} transparent animationType="fade">
        <DismissKeyboardView>
          <KeyboardAvoidingView
            style={{ flex: 1 }}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          >
            <View style={styles.modalOverlay}>
              <View style={styles.modalBox}>
                <Text style={styles.modalTitle}>
                  {modalType === 'entrada'
                    ? 'Registar Entrada no Stock'
                    : 'Registar Saída do Stock'}
                </Text>

                <Text style={styles.modalLabel}>Motivo</Text>
                <View style={styles.reasonRow}>
                  {reasons.map((r) => (
                    <Pressable
                      key={r.key}
                      style={[
                        styles.reasonChip,
                        reasonCategory === r.key && styles.reasonChipActive,
                      ]}
                      onPress={() => {
                        setReasonCategory(r.key);
                        setAmount('');
                        setTotalQuantityReceived('');
                        setTotalPaid('');
                      }}
                    >
                      <Text
                        style={[
                          styles.reasonChipText,
                          reasonCategory === r.key && styles.reasonChipTextActive,
                        ]}
                      >
                        {r.label}
                      </Text>
                    </Pressable>
                  ))}
                </View>

                {modalType === 'entrada' && reasonCategory === 'compra' && (
                  <>
                    <Text style={styles.modalLabel}>
                      Quantas {getUnitSuffix(product.unit, 2)} compraste no total?
                    </Text>

                    {!showHelper ? (
                      <>
                        <TextInput
                          style={styles.modalInput}
                          keyboardType="number-pad"
                          placeholder="Ex: 72"
                          placeholderTextColor={theme.colors.outline}
                          value={totalQuantityReceived}
                          onChangeText={(t) => setTotalQuantityReceived(t.replace(/[^0-9]/g, ''))}
                        />
                        <Pressable style={styles.helperToggle} onPress={() => setShowHelper(true)}>
                          <Calculator size={16} color={theme.colors.primary} />
                          <Text style={styles.helperToggleText}>
                            Não sei de cabeça, ajuda-me a somar
                          </Text>
                        </Pressable>
                      </>
                    ) : (
                      <View style={styles.helperBox}>
                        <Text style={styles.helperHint}>
                          Ex: comprei 6 caixas, cada caixa tem 12 pacotes
                        </Text>

                        <View style={styles.helperRow}>
                          <TextInput
                            style={[styles.modalInput, styles.helperInput]}
                            keyboardType="number-pad"
                            placeholder="Nº de embalagens"
                            placeholderTextColor={theme.colors.outline}
                            value={helperPackages}
                            onChangeText={(t) => setHelperPackages(t.replace(/[^0-9]/g, ''))}
                            autoFocus
                          />
                          <Text style={styles.helperTimes}>×</Text>
                          <TextInput
                            style={[styles.modalInput, styles.helperInput]}
                            keyboardType="number-pad"
                            placeholder={`${getUnitSuffix(product.unit, 2)} cada`}
                            placeholderTextColor={theme.colors.outline}
                            value={helperUnitsEach}
                            onChangeText={(t) => setHelperUnitsEach(t.replace(/[^0-9]/g, ''))}
                          />
                        </View>

                        {Number(helperPackages) > 0 && Number(helperUnitsEach) > 0 ? (
                          <View style={styles.helperResultRow}>
                            <Text style={styles.helperResult}>
                              = {Number(helperPackages) * Number(helperUnitsEach)}{' '}
                              {getUnitSuffix(product.unit, 2)}
                            </Text>
                            <Pressable
                              style={styles.helperConfirmBtn}
                              onPress={() => {
                                setTotalQuantityReceived(
                                  String(Number(helperPackages) * Number(helperUnitsEach))
                                );
                                setShowHelper(false);
                              }}
                            >
                              <Check size={14} color={theme.colors.onPrimary} />
                              <Text style={styles.helperConfirmText}>Usar este valor</Text>
                            </Pressable>
                          </View>
                        ) : (
                          <Pressable
                            style={styles.helperCancel}
                            onPress={() => setShowHelper(false)}
                          >
                            <Text style={styles.helperCancelText}>
                              Voltar a escrever direto
                            </Text>
                          </Pressable>
                        )}
                      </View>
                    )}

                    <Text style={styles.modalLabel}>Quanto pagaste no total? (Kz)</Text>
                    <TextInput
                      style={styles.modalInput}
                      keyboardType="number-pad"
                      placeholder="Ex: 15000"
                      placeholderTextColor={theme.colors.outline}
                      value={totalPaid}
                      onChangeText={(t) => setTotalPaid(t.replace(/[^0-9]/g, ''))}
                    />

                    {calculatedUnitCost > 0 && (
                      <View style={styles.resultHighlight}>
                        <View style={styles.comparisonRow}>
                          <Text style={styles.comparisonLabel}>Custo un.:</Text>
                          <Text style={styles.comparisonValue}>
                            {calculatedUnitCost.toLocaleString('pt-AO')} Kz
                          </Text>
                        </View>

                        <View style={styles.comparisonRow}>
                          <Text style={styles.comparisonLabel}>Preço de venda:</Text>
                          <Text style={styles.comparisonValue}>
                            {product.salePrice.toLocaleString('pt-AO')} Kz
                          </Text>
                        </View>

                        <View style={styles.divider} />

                        <View style={styles.comparisonRow}>
                          <Text style={styles.profitLabel}>Ganho por {getUnitSuffix(product.unit, 1)}:</Text>
                          <Text
                            style={[
                              styles.profitValue,
                              product.salePrice - calculatedUnitCost < 0 && styles.negativeProfit,
                            ]}
                          >
                            {product.salePrice - calculatedUnitCost >= 0 ? '+' : ''}
                            {(product.salePrice - calculatedUnitCost).toLocaleString('pt-AO')} Kz
                          </Text>
                        </View>
                      </View>
                    )}
                  </>
                )}

                {modalType !== 'entrada' || reasonCategory !== 'compra' ? (
                  <>
                    <Text style={styles.modalLabel}>Quantidade</Text>
                    <View style={styles.inputWithMic}>
                      <TextInput
                        style={[styles.modalInput, styles.inputFlex]}
                        keyboardType="number-pad"
                        placeholder="0"
                        placeholderTextColor={theme.colors.outline}
                        value={amount}
                        onChangeText={(t) => setAmount(t.replace(/[^0-9]/g, ''))}
                      />
                    </View>
                  </>
                ) : null}

                <View style={styles.modalActions}>
                  <Pressable style={styles.modalCancel} onPress={() => setModalType(null)}>
                    <Text style={styles.modalCancelText}>Cancelar</Text>
                  </Pressable>
                  <Pressable
                    style={[styles.modalConfirm, isFormInvalid && styles.modalConfirmDisabled]}
                    onPress={confirmMovement}
                    disabled={isFormInvalid}
                  >
                    <Text style={styles.modalConfirmText}>Confirmar</Text>
                  </Pressable>
                </View>
              </View>
            </View>
          </KeyboardAvoidingView>
        </DismissKeyboardView>
      </Modal>

      {/* Modal de Seleção de Fornecedor */}
      <Modal visible={showSupplierPicker} transparent animationType="slide">
        <DismissKeyboardView>
          <KeyboardAvoidingView
            style={{ flex: 1 }}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          >
            <View style={styles.pickerOverlay}>
              <View style={styles.pickerBox}>
                <View style={styles.pickerHeader}>
                  <Text style={styles.pickerTitle}>Vincular Fornecedor</Text>
                  <Pressable onPress={() => setShowSupplierPicker(false)} hitSlop={12}>
                    <X size={20} color={theme.colors.onSurfaceVariant} />
                  </Pressable>
                </View>

                {!showNewSupplierForm ? (
                  <>
                    {allSuppliers.length === 0 ? (
                      <View style={styles.pickerEmpty}>
                        <Text style={styles.emptyText}>Ainda não tens fornecedores cadastrados.</Text>
                      </View>
                    ) : (
                      <FlatList
                        keyboardShouldPersistTaps="handled"
                        data={allSuppliers}
                        keyExtractor={(item) => item.id}
                        style={{ maxHeight: 280 }}
                        renderItem={({ item }) => (
                          <Pressable
                            style={styles.pickerRow}
                            onPress={() => handleLinkSupplier(item)}
                          >
                            <Text style={styles.pickerRowText}>{item.name}</Text>
                            {item.phone && (
                              <Text style={styles.pickerPhoneText}>{item.phone}</Text>
                            )}
                          </Pressable>
                        )}
                      />
                    )}

                    <Pressable
                      style={styles.newSupplierBtn}
                      onPress={() => setShowNewSupplierForm(true)}
                    >
                      <Plus size={18} color={theme.colors.primary} />
                      <Text style={styles.newSupplierBtnText}>Cadastrar novo fornecedor</Text>
                    </Pressable>
                  </>
                ) : (
                  <View style={styles.newSupplierForm}>
                    <Text style={styles.modalLabel}>Nome do fornecedor</Text>
                    <TextInput
                      style={[styles.modalInput, supplierNameError && styles.inputError]}
                      placeholder="Ex: João, Mercado do Kikolo"
                      placeholderTextColor={theme.colors.outline}
                      value={newSupplierName}
                      onChangeText={(t) => {
                        // Garante que o nome começa por letras
                        const clean = t.replace(/^[^a-zA-ZÀ-ÿ]+/, '');
                        setNewSupplierName(clean);
                      }}
                      autoFocus
                    />
                    {supplierNameError && (
                      <Text style={{ color: theme.colors.error, fontSize: 12 }}>
                        O nome deve começar com letras e não pode conter apenas números.
                      </Text>
                    )}

                    <Text style={styles.modalLabel}>Telefone</Text>
                    <TextInput
                      style={[styles.modalInput, phoneError && styles.inputError]}
                      placeholder="9XX XXX XXX"
                      placeholderTextColor={theme.colors.outline}
                      keyboardType="number-pad"
                      maxLength={9}
                      value={newSupplierPhone}
                      onChangeText={(t) => {
                        // Apenas números, máximo 9 dígitos começando por 9
                        const numeric = t.replace(/[^0-9]/g, '');
                        if (numeric.length === 0 || numeric.startsWith('9')) {
                          setNewSupplierPhone(numeric.slice(0, 9));
                        }
                      }}
                    />
                    {phoneError && (
                      <Text style={{ color: theme.colors.error, fontSize: 12 }}>
                        O telefone deve começar com 9 e ter exatamente 9 dígitos.
                      </Text>
                    )}

                    <View style={styles.modalActions}>
                      <Pressable
                        style={styles.modalCancel}
                        onPress={() => setShowNewSupplierForm(false)}
                      >
                        <Text style={styles.modalCancelText}>Voltar</Text>
                      </Pressable>
                      <Pressable
                        style={[
                          styles.modalConfirm,
                          (!newSupplierName.trim() || supplierNameError || creatingSupplier || phoneError || cleanPhone.length !== 9) &&
                            styles.modalConfirmDisabled,
                        ]}
                        onPress={handleCreateAndLinkSupplier}
                        disabled={!newSupplierName.trim() || supplierNameError || creatingSupplier || phoneError || cleanPhone.length !== 9}
                      >
                        <Text style={styles.modalConfirmText}>
                          {creatingSupplier ? 'A criar...' : 'Criar e Vincular'}
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                )}
              </View>
            </View>
          </KeyboardAvoidingView>
        </DismissKeyboardView>
      </Modal>

      {/* Modal Comprovativo de Compra */}
      <Modal visible={showPurchaseReceiptPrompt} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.receiptModalBox}>
            <Text style={styles.receiptTitle}>Comprovativo de Compra</Text>

            <View style={styles.receiptCard}>
              <Text style={styles.receiptSupplier}>
                {selectedSupplierForReceipt?.name ?? 'Fornecedor'}
              </Text>
              <Text style={styles.receiptDate}>
                {lastPurchase?.date.toLocaleDateString('pt-AO', {
                  day: '2-digit',
                  month: 'long',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </Text>

              <View style={styles.dashedDivider} />

              <View style={styles.receiptRow}>
                <Text style={styles.receiptLabel}>Produto</Text>
                <Text style={styles.receiptValue}>{lastPurchase?.productName}</Text>
              </View>
              <View style={styles.receiptRow}>
                <Text style={styles.receiptLabel}>Quantidade</Text>
                <Text style={styles.receiptValue}>
                  {lastPurchase?.quantity} {lastPurchase?.unit}
                </Text>
              </View>
              <View style={styles.receiptRow}>
                <Text style={styles.receiptLabel}>Preço unitário</Text>
                <Text style={styles.receiptValue}>
                  {lastPurchase?.unitCost.toLocaleString('pt-AO')} Kz
                </Text>
              </View>

              <View style={styles.dashedDivider} />

              <View style={styles.receiptTotalRow}>
                <Text style={styles.receiptTotalLabel}>Total Pago</Text>
                <Text style={styles.receiptTotalValue}>
                  {lastPurchase?.total.toLocaleString('pt-AO')} Kz
                </Text>
              </View>
            </View>

            <View style={styles.receiptActions}>
              <Pressable
                style={styles.receiptSecondaryBtn}
                onPress={() => {
                  setShowPurchaseReceiptPrompt(false);
                  setLastPurchase(null);
                }}
              >
                <Text style={styles.receiptSecondaryText}>Fechar</Text>
              </Pressable>
              <Pressable
                style={styles.receiptPrimaryBtn}
                onPress={handleExportReceiptPDF}
                disabled={generatingReceipt}
              >
                {generatingReceipt ? (
                  <ActivityIndicator size="small" color={theme.colors.onPrimary} />
                ) : (
                  <>
                    <FileDown size={18} color={theme.colors.onPrimary} />
                    <Text style={styles.receiptPrimaryText}>Gerar PDF</Text>
                  </>
                )}
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Alerta Customizado AppAlertModal */}
      <AppAlertModal
        visible={alertConfig.visible}
        title={alertConfig.title}
        message={alertConfig.message}
        type={alertConfig.type}
        confirmText={alertConfig.confirmText}
        showCancel={alertConfig.showCancel}
        onConfirm={alertConfig.onConfirm ?? (() => setAlertConfig((prev) => ({ ...prev, visible: false })))}
        onCancel={alertConfig.onCancel ?? (() => setAlertConfig((prev) => ({ ...prev, visible: false })))}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: theme.spacing.marginMobile,
    paddingTop: theme.spacing.stackLg,
    paddingBottom: theme.spacing.stackMd,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.surfaceContainer,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: theme.rounded.full,
    backgroundColor: theme.colors.surfaceContainerLow,
    justifyContent: 'center',
    alignItems: 'center',
  },
  editBtn: {
    width: 40,
    height: 40,
    borderRadius: theme.rounded.full,
    backgroundColor: theme.colors.surfaceContainerLow,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 8,
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: theme.rounded.full,
    justifyContent: 'center',
    alignItems: 'center',
  },
  deleteBtn: {
    backgroundColor: theme.colors.errorContainer,
  },
  btnPressed: {
    opacity: 0.8,
  },
  headerTitle: {
    ...theme.typography.headlineMd,
    color: theme.colors.onBackground,
    flex: 1,
    textAlign: 'center',
    marginHorizontal: 8,
  },
  content: {
    paddingHorizontal: theme.spacing.marginMobile,
    paddingTop: theme.spacing.stackLg,
    paddingBottom: 40,
    gap: theme.spacing.stackLg,
  },
  stockCard: {
    backgroundColor: theme.colors.surfaceContainerLowest,
    borderRadius: theme.rounded.lg,
    padding: theme.spacing.stackLg,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
    alignItems: 'center',
  },
  stockLabel: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
  },
  stockValue: {
    ...theme.typography.displayCurrency,
    color: theme.colors.primary,
    fontSize: 36,
    marginVertical: 4,
  },
  unitText: {
    fontSize: 20,
    color: theme.colors.onSurfaceVariant,
    fontWeight: '400',
  },
  priceLabel: {
    ...theme.typography.labelBold,
    color: theme.colors.onBackground,
    marginTop: 4,
  },
  actionRow: {
    flexDirection: 'row',
    gap: theme.spacing.stackMd,
  },
  actionBtn: {
    flex: 1,
    height: 52,
    borderRadius: theme.rounded.default,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  actionEntrada: {
    backgroundColor: theme.colors.primary,
  },
  actionSaida: {
    backgroundColor: theme.colors.surfaceContainerHigh,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
  },
  actionTextEntrada: {
    ...theme.typography.labelBold,
    color: theme.colors.onPrimary,
  },
  actionTextSaida: {
    ...theme.typography.labelBold,
    color: theme.colors.onBackground,
  },
  sectionCard: {
    backgroundColor: theme.colors.surfaceContainerLowest,
    borderRadius: theme.rounded.lg,
    padding: theme.spacing.stackLg,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: theme.spacing.stackMd,
  },
  sectionTitle: {
    ...theme.typography.headlineMd,
    color: theme.colors.onBackground,
    fontSize: 16,
  },
  addSupplierBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  addSupplierText: {
    ...theme.typography.labelBold,
    color: theme.colors.primary,
    fontSize: 13,
  },
  emptyText: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
    fontSize: 13,
    fontStyle: 'italic',
  },
  supplierRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.surfaceContainer,
  },
  supplierInfo: {
    flex: 1,
  },
  supplierName: {
    ...theme.typography.labelBold,
    color: theme.colors.onBackground,
  },
  phoneRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  supplierPhone: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
    fontSize: 12,
  },
  unlinkBtn: {
    padding: 6,
  },
  movRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.surfaceContainer,
  },
  movLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  movIconCircle: {
    width: 36,
    height: 36,
    borderRadius: theme.rounded.full,
    justifyContent: 'center',
    alignItems: 'center',
  },
  movIconEntrada: {
    backgroundColor: '#E8F5E9',
  },
  movIconSaida: {
    backgroundColor: theme.colors.errorContainer,
  },
  movReason: {
    ...theme.typography.labelBold,
    color: theme.colors.onBackground,
    fontSize: 14,
  },
  movDate: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
    fontSize: 11,
    marginTop: 2,
  },
  movQty: {
    ...theme.typography.headlineMd,
    fontSize: 16,
  },
  movQtyIn: {
    color: '#2e7d32',
  },
  movQtyOut: {
    color: theme.colors.error,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: theme.spacing.marginMobile,
  },
  modalBox: {
    width: '100%',
    backgroundColor: theme.colors.surfaceContainerLowest,
    borderRadius: theme.rounded.lg,
    padding: theme.spacing.stackLg,
    gap: theme.spacing.stackMd,
  },
  modalTitle: {
    ...theme.typography.headlineMd,
    color: theme.colors.onBackground,
  },
  modalLabel: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
    fontSize: 13,
  },
  reasonRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  reasonChip: {
    backgroundColor: theme.colors.surfaceContainerLow,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: theme.rounded.full,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
  },
  reasonChipActive: {
    backgroundColor: theme.colors.primary,
    borderColor: theme.colors.primary,
  },
  reasonChipText: {
    ...theme.typography.bodyMd,
    color: theme.colors.onBackground,
    fontSize: 12,
  },
  reasonChipTextActive: {
    color: theme.colors.onPrimary,
    fontWeight: '700',
  },
  modalInput: {
    backgroundColor: theme.colors.surfaceContainerLow,
    borderRadius: theme.rounded.default,
    paddingHorizontal: 14,
    height: 48,
    color: theme.colors.onBackground,
    fontSize: 15,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
  },
  inputError: {
    borderColor: theme.colors.error,
  },
  inputWithMic: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  inputFlex: {
    flex: 1,
  },
  helperToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
  },
  helperToggleText: {
    ...theme.typography.labelBold,
    color: theme.colors.primary,
    fontSize: 12,
  },
  helperBox: {
    backgroundColor: theme.colors.surfaceContainerLow,
    padding: theme.spacing.stackMd,
    borderRadius: theme.rounded.md,
    gap: 8,
  },
  helperHint: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
    fontSize: 11,
  },
  helperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  helperInput: {
    flex: 1,
    backgroundColor: theme.colors.surfaceContainerLowest,
  },
  helperTimes: {
    fontSize: 18,
    color: theme.colors.onSurfaceVariant,
  },
  helperResultRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
  },
  helperResult: {
    ...theme.typography.labelBold,
    color: theme.colors.primary,
    fontSize: 14,
  },
  helperConfirmBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: theme.colors.primary,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: theme.rounded.sm,
  },
  helperConfirmText: {
    ...theme.typography.labelBold,
    color: theme.colors.onPrimary,
    fontSize: 11,
  },
  helperCancel: {
    alignSelf: 'center',
    paddingTop: 4,
  },
  helperCancelText: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
    fontSize: 12,
  },
  modalHint: {
    ...theme.typography.labelBold,
    color: theme.colors.primary,
    fontSize: 12,
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: theme.spacing.stackMd,
    marginTop: theme.spacing.stackSm,
  },
  modalCancel: {
    paddingVertical: 10,
    paddingHorizontal: 16,
  },
  modalCancelText: {
    ...theme.typography.labelBold,
    color: theme.colors.onSurfaceVariant,
  },
  modalConfirm: {
    backgroundColor: theme.colors.primary,
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: theme.rounded.default,
  },
  modalConfirmDisabled: {
    opacity: 0.5,
  },
  modalConfirmText: {
    ...theme.typography.labelBold,
    color: theme.colors.onPrimary,
  },
  pickerOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  pickerBox: {
    backgroundColor: theme.colors.surfaceContainerLowest,
    borderTopLeftRadius: theme.rounded.lg,
    borderTopRightRadius: theme.rounded.lg,
    padding: theme.spacing.stackLg,
    gap: theme.spacing.stackMd,
  },
  pickerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  pickerTitle: {
    ...theme.typography.headlineMd,
    color: theme.colors.onBackground,
  },
  pickerEmpty: {
    paddingVertical: 20,
    alignItems: 'center',
  },
  pickerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.surfaceContainer,
  },
  pickerRowText: {
    ...theme.typography.labelBold,
    color: theme.colors.onBackground,
  },
  pickerPhoneText: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
    fontSize: 12,
  },
  newSupplierBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
  },
  newSupplierBtnText: {
    ...theme.typography.labelBold,
    color: theme.colors.primary,
  },
  newSupplierForm: {
    gap: theme.spacing.stackSm,
  },
  receiptModalBox: {
    width: '100%',
    backgroundColor: theme.colors.surfaceContainerLowest,
    borderRadius: theme.rounded.lg,
    padding: theme.spacing.stackLg,
    gap: theme.spacing.stackMd,
  },
  receiptTitle: {
    ...theme.typography.headlineMd,
    color: theme.colors.onBackground,
    textAlign: 'center',
  },
  receiptCard: {
    backgroundColor: theme.colors.surfaceContainerLow,
    borderRadius: theme.rounded.md,
    padding: theme.spacing.stackMd,
    gap: 4,
  },
  receiptSupplier: {
    ...theme.typography.headlineMd,
    color: theme.colors.primary,
    fontSize: 16,
  },
  receiptDate: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
    fontSize: 11,
  },
  dashedDivider: {
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.outlineVariant,
    borderStyle: 'dashed',
    marginVertical: 8,
  },
  receiptRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  receiptLabel: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
    fontSize: 12,
  },
  receiptValue: {
    ...theme.typography.labelBold,
    color: theme.colors.onBackground,
    fontSize: 12,
  },
  receiptTotalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  receiptTotalLabel: {
    ...theme.typography.labelBold,
    color: theme.colors.onBackground,
    fontSize: 14,
  },
  receiptTotalValue: {
    ...theme.typography.headlineMd,
    color: theme.colors.primary,
    fontSize: 18,
  },
  receiptActions: {
    flexDirection: 'row',
    gap: theme.spacing.stackMd,
    marginTop: theme.spacing.stackSm,
  },
  receiptSecondaryBtn: {
    flex: 1,
    height: 48,
    borderRadius: theme.rounded.default,
    backgroundColor: theme.colors.surfaceContainerLow,
    justifyContent: 'center',
    alignItems: 'center',
  },
  receiptSecondaryText: {
    ...theme.typography.labelBold,
    color: theme.colors.onBackground,
  },
  receiptPrimaryBtn: {
    flex: 1,
    height: 48,
    borderRadius: theme.rounded.default,
    backgroundColor: theme.colors.primary,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
  },
  receiptPrimaryText: {
    ...theme.typography.labelBold,
    color: theme.colors.onPrimary,
  },
  resultHighlight: {
    backgroundColor: theme.colors.surfaceContainerLow,
    borderRadius: theme.rounded.default,
    padding: 12,
    marginTop: 12,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
    gap: 6,
  },
  comparisonRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  comparisonLabel: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
    fontSize: 13,
  },
  comparisonValue: {
    ...theme.typography.labelBold,
    color: theme.colors.onBackground,
    fontSize: 13,
  },
  divider: {
    height: 1,
    backgroundColor: theme.colors.outlineVariant,
    marginVertical: 2,
  },
  profitLabel: {
    ...theme.typography.labelBold,
    color: theme.colors.onBackground,
    fontSize: 13,
  },
  profitValue: {
    ...theme.typography.labelBold,
    color: '#2e7d32',
    fontSize: 14,
    fontWeight: '700',
  },
  negativeProfit: {
    color: theme.colors.error,
  },
});