import { DismissKeyboardView } from '@/src/components/DismissKeyboardView';
import { Skeleton } from '@/src/components/Skeleton';
import { VoiceInputButton } from '@/src/components/VoiceInputButton';
import { ENTRADA_REASONS, SAIDA_REASONS } from '@/src/constants/movement-reasons';
import { theme } from '@/src/constants/theme';
import { getPriceLabel, getUnitSuffix } from '@/src/constants/unit-labels';
import { db } from '@/src/db/client';
import { CustomerRepository } from '@/src/repositories/customer.repository';
import { InventoryRepository } from '@/src/repositories/inventory.repository';
import { ProductSupplierRepository } from '@/src/repositories/product-supplier.repository';
import { ProductRepository } from '@/src/repositories/product.repository';
import { getSettingValue } from '@/src/repositories/settings.repository';
import { markTrustedSystemTransition } from '@/src/services/security.service';
import { parseQuantityFromVoice } from '@/src/services/voice-command.service';
import { isValidAngolaPhone } from '@/src/utils/validation';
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
  UserPlus,
  X
} from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View
} from 'react-native';

const productRepo = new ProductRepository(db);
const inventoryRepo = new InventoryRepository(db);
const customerRepo = new CustomerRepository(db);
const productSupplierRepo = new ProductSupplierRepository(db);

type Product = { id: string; name: string; unit: string; salePrice: number; };
type Movement = {
  id: string;
  type: 'entrada' | 'saida' | 'ajuste' | null;
  quantity: number;
  reason: string | null;
  createdAt: Date;
};
type Supplier = { id: string; name: string; phone: string | null };

type LastPurchase = { productName: string; quantity: number; unit: string; unitCost: number; total: number; date: Date };


export default function ProdutoDetalhe() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [product, setProduct] = useState<Product | null>(null);
  const [movements, setMovements] = useState<Movement[]>([]);
  const [stock, setStock] = useState(0);
  const [modalType, setModalType] = useState<'entrada' | 'saida' | null>(null);
  const [amount, setAmount] = useState('');
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [allSuppliers, setAllSuppliers] = useState<Supplier[]>([]);
  const [showSupplierPicker, setShowSupplierPicker] = useState(false);
  const [reasonCategory, setReasonCategory] = useState<string | null>(null);
  const [unitCost, setUnitCost] = useState('');
  const [showNewSupplierForm, setShowNewSupplierForm] = useState(false);
  const [newSupplierName, setNewSupplierName] = useState('');
  const [newSupplierPhone, setNewSupplierPhone] = useState('');
  const [creatingSupplier, setCreatingSupplier] = useState(false);
  const [costMode, setCostMode] = useState<'por_unidade' | 'total_lote'>('por_unidade');
  const [totalQuantityReceived, setTotalQuantityReceived] = useState('');
  const [totalPaid, setTotalPaid] = useState('');
  const [showHelper, setShowHelper] = useState(false);
  const [helperPackages, setHelperPackages] = useState('');
  const [helperUnitsEach, setHelperUnitsEach] = useState('');
  const [lastPurchase, setLastPurchase] = useState<LastPurchase | null>(null);
  const [showPurchaseReceiptPrompt, setShowPurchaseReceiptPrompt] = useState(false);
  const [generatingReceipt, setGeneratingReceipt] = useState(false);
  const [showSupplierSelectForReceipt, setShowSupplierSelectForReceipt] = useState(false);
  const [selectedSupplierForReceipt, setSelectedSupplierForReceipt] = useState<Supplier | null>(null);
  const [previewUri, setPreviewUri] = useState<string | null>(null);



  const reasons = modalType === 'entrada' ? ENTRADA_REASONS : SAIDA_REASONS;
  const phoneError = newSupplierPhone.length > 0 && !isValidAngolaPhone(newSupplierPhone);
  const calculatedUnitCost = Number(totalQuantityReceived) > 0 && Number(totalPaid) > 0
    ? Number(totalPaid) / Number(totalQuantityReceived)
    : 0;
  useFocusEffect(
    useCallback(() => {
      load();
    }, [id])
  );

  useEffect(() => {
    setReasonCategory(null);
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
    if (!newSupplierName.trim() || creatingSupplier || phoneError) return;
    setCreatingSupplier(true);

    try {
      const supplierId = await customerRepo.create({
        type: 'fornecedor',
        name: newSupplierName.trim(),
        phone: newSupplierPhone.length > 0 ? newSupplierPhone.replace(/\D/g, '') : undefined,
      });

      await productSupplierRepo.link(id, supplierId);

      setNewSupplierName('');
      setNewSupplierPhone('');
      setShowNewSupplierForm(false);
      setShowSupplierPicker(false);
      load();
    } catch {
      Alert.alert('Erro', 'Não foi possível criar o fornecedor.');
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

  function handleVoiceAmount(setter: (v: string) => void) {
    return (text: string) => {
      const quantity = parseQuantityFromVoice(text);
      if (quantity === null) {
        Alert.alert('Não percebi', `Não consegui entender um número em "${text}". Escreve o valor.`);
        return;
      }
      setter(String(quantity));
    };
  }

  async function confirmMovement() {
    if (!modalType || !reasonCategory) return;

    let quantity: number;
    let unitCostValue: number | undefined;

    if (modalType === 'entrada' && reasonCategory === 'compra' && costMode === 'total_lote') {
      quantity = Number(totalQuantityReceived);
      unitCostValue = calculatedUnitCost;
    } else {
      quantity = Number(amount);
      unitCostValue = modalType === 'entrada' && reasonCategory === 'compra' ? Number(unitCost) || undefined : undefined;
    }

    if (quantity <= 0) return;

    const movementId = await inventoryRepo.addMovement({
      productId: id,
      type: modalType,
      quantity,
      reasonCategory,
      reason: reasons.find((r) => r.key === reasonCategory)?.label,
      unitCost: unitCostValue,
    });

    const totalPaidAmount = unitCostValue ? unitCostValue * quantity : 0;

    if (modalType === 'entrada' && reasonCategory === 'compra' && totalPaidAmount > 0) {
      setLastPurchase({ productName: product!.name, quantity, unit: product!.unit, unitCost: unitCostValue!, total: totalPaidAmount, date: new Date() });

      if (suppliers.length > 1) {
        setShowSupplierSelectForReceipt(true); // pede para escolher, antes do prompt do comprovativo
      } else {
        setSelectedSupplierForReceipt(suppliers[0] ?? null);
        setShowPurchaseReceiptPrompt(true);
      }
    }
    // reset geral
    setAmount(''); setReasonCategory(null); setUnitCost('');
    setTotalQuantityReceived(''); setTotalPaid(''); setHelperPackages(''); setHelperUnitsEach('');
    setCostMode('por_unidade'); setShowHelper(false);
    setModalType(null);
    load();

    // Se foi uma compra com custo definido, oferece o comprovativo
    if (modalType === 'entrada' && reasonCategory === 'compra' && totalPaidAmount > 0) {
      setLastPurchase({ productName: product!.name, quantity, unit: product!.unit, unitCost: unitCostValue!, total: totalPaidAmount, date: new Date() });
      setShowPurchaseReceiptPrompt(true);
    }
  }

  async function handleGeneratePurchaseReceipt() {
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
            <div class="subtitle">${lastPurchase.date.toLocaleDateString('pt-AO', { day: '2-digit', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</div>
          </div>
          <div class="divider"></div>
          <div class="row"><span>Fornecedor</span><span>${supplierName}</span></div>
          <div class="row"><span>Produto</span><span>${lastPurchase.productName}</span></div>
          <div class="row"><span>Quantidade</span><span>${lastPurchase.quantity} ${lastPurchase.unit}</span></div>
          <div class="row"><span>Preço unitário</span><span>${lastPurchase.unitCost.toLocaleString('pt-AO')} Kz</span></div>
          <div class="divider"></div>
          <div class="total-row">Total pago: ${lastPurchase.total.toLocaleString('pt-AO')} Kz</div>
          <div class="footer"><p>Documento gerado via SmartZunga</p></div>
        </body>
      </html>
    `;

      const { uri } = await Print.printToFileAsync({ html });

      setPreviewUri(uri)
    } catch {
      Alert.alert('Erro', 'Não foi possível gerar o comprovativo.');
    } finally {
      setGeneratingReceipt(false);
    }
  }

  async function handleExportReceiptPDF() {
  if (!lastPurchase) return;
  setGeneratingReceipt(true);
  try {
    const businessName = (await getSettingValue('business_name')) ?? 'SmartZunga';
    const supplierName = selectedSupplierForReceipt?.name ?? 'Fornecedor';

    const html = `<!-- mesmo HTML já construído anteriormente -->`;
    const { uri } = await Print.printToFileAsync({ html });
    await Sharing.shareAsync(uri, { UTI: '.pdf', mimeType: 'application/pdf' });
  } catch {
    Alert.alert('Erro', 'Não foi possível gerar o PDF.');
  } finally {
    setGeneratingReceipt(false);
  }
}

  async function handleSharePreview() {
    if (!previewUri) return;
    markTrustedSystemTransition()
    await Sharing.shareAsync(previewUri, { UTI: '.pdf', mimeType: 'application/pdf' });
    setPreviewUri(null);
    setShowPurchaseReceiptPrompt(false);
  }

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
        <Pressable style={styles.backBtn} onPress={() => router.back()} hitSlop={12}>
          <ArrowLeft size={22} color={theme.colors.onBackground} />
        </Pressable>
        <Text style={styles.headerTitle} numberOfLines={1}>
          {product.name}
        </Text>
        <Pressable style={styles.editBtn} onPress={() => router.push(`/(tabs)/estoque/produto/editar?id=${id}`)} hitSlop={12}>
          <Pencil size={20} color={theme.colors.primary} />
        </Pressable>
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
            onPress={() => setModalType('entrada')}
          >
            <Plus color={theme.colors.onPrimary} size={20} />
            <Text style={styles.actionTextEntrada}>Registar Entrada</Text>
          </Pressable>

          <Pressable
            style={[styles.actionBtn, styles.actionSaida]}
            onPress={() => setModalType('saida')}
          >
            <Minus color={theme.colors.onPrimaryContainer} size={20} />
            <Text style={styles.actionTextSaida}>Registar Saída</Text>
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
                  {modalType === 'entrada' ? 'Registar Entrada no Stock' : 'Registar Saída do Stock'}
                </Text>

                <Text style={styles.modalLabel}>Motivo</Text>
                <View style={styles.reasonRow}>
                  {reasons.map((r) => (
                    <Pressable
                      key={r.key}
                      style={[styles.reasonChip, reasonCategory === r.key && styles.reasonChipActive]}
                      onPress={() => setReasonCategory(r.key)}
                    >
                      <Text style={[styles.reasonChipText, reasonCategory === r.key && styles.reasonChipTextActive]}>
                        {r.label}
                      </Text>
                    </Pressable>
                  ))}
                </View>

                {modalType === 'entrada' && reasonCategory === 'compra' && (
                  <>
                    <View style={styles.costModeRow}>
                      <Pressable
                        style={[styles.costModeChip, costMode === 'por_unidade' && styles.costModeChipActive]}
                        onPress={() => setCostMode('por_unidade')}
                      >
                        <Text style={[styles.costModeText, costMode === 'por_unidade' && styles.costModeTextActive]}>
                          Sei o preço por {getUnitSuffix(product.unit, 1)}
                        </Text>
                      </Pressable>
                      <Pressable
                        style={[styles.costModeChip, costMode === 'total_lote' && styles.costModeChipActive]}
                        onPress={() => setCostMode('total_lote')}
                      >
                        <Text style={[styles.costModeText, costMode === 'total_lote' && styles.costModeTextActive]}>
                          Comprei em quantidade, sei o total
                        </Text>
                      </Pressable>
                    </View>

                    {costMode === 'por_unidade' ? (
                      <>
                        <Text style={styles.modalLabel}>Quantidade</Text>
                        <View style={styles.inputWithMic}>
                          <TextInput
                            style={[styles.modalInput, styles.inputFlex]}
                            keyboardType="numeric"
                            placeholder="0"
                            placeholderTextColor={theme.colors.outline}
                            value={amount}
                            onChangeText={setAmount}
                          />
                          <VoiceInputButton onResult={handleVoiceAmount(setAmount)} size={44} />
                        </View>
                        <Text style={styles.modalLabel}>Quanto pagaste por {getUnitSuffix(product.unit, 1)}? (opcional)</Text>
                        <TextInput style={styles.modalInput} keyboardType="numeric" placeholder="0" placeholderTextColor={theme.colors.outline} value={unitCost} onChangeText={setUnitCost} />
                      </>
                    ) : (
                      <>
                        <Text style={styles.modalLabel}>Quantas {getUnitSuffix(product.unit, 2)} recebeste no total?</Text>

                        {!showHelper ? (
                          <>
                            <TextInput
                              style={styles.modalInput}
                              keyboardType="numeric"
                              placeholder="Ex: 72"
                              placeholderTextColor={theme.colors.outline}
                              value={totalQuantityReceived}
                              onChangeText={setTotalQuantityReceived}
                            />
                            <Pressable style={styles.helperToggle} onPress={() => setShowHelper(true)}>
                              <Calculator size={16} color={theme.colors.primary} />
                              <Text style={styles.helperToggleText}>Não sei de cabeça, ajuda-me a somar</Text>
                            </Pressable>
                          </>
                        ) : (
                          <View style={styles.helperBox}>
                            <Text style={styles.helperHint}>Ex: comprei 6 caixas, cada caixa tem 12 pacotes</Text>

                            <View style={styles.helperRow}>
                              <TextInput
                                style={[styles.modalInput, styles.helperInput]}
                                keyboardType="numeric"
                                placeholder="Nº de embalagens"
                                placeholderTextColor={theme.colors.outline}
                                value={helperPackages}
                                onChangeText={setHelperPackages}
                                autoFocus
                              />
                              <Text style={styles.helperTimes}>×</Text>
                              <TextInput
                                style={[styles.modalInput, styles.helperInput]}
                                keyboardType="numeric"
                                placeholder={`${getUnitSuffix(product.unit, 2)} cada`}
                                placeholderTextColor={theme.colors.outline}
                                value={helperUnitsEach}
                                onChangeText={setHelperUnitsEach}
                              />
                            </View>

                            {Number(helperPackages) > 0 && Number(helperUnitsEach) > 0 ? (
                              <View style={styles.helperResultRow}>
                                <Text style={styles.helperResult}>
                                  = {Number(helperPackages) * Number(helperUnitsEach)} {getUnitSuffix(product.unit, 2)}
                                </Text>
                                <Pressable
                                  style={styles.helperConfirmBtn}
                                  onPress={() => {
                                    setTotalQuantityReceived(String(Number(helperPackages) * Number(helperUnitsEach)));
                                    setShowHelper(false);
                                  }}
                                >
                                  <Check size={14} color={theme.colors.onPrimary} />
                                  <Text style={styles.helperConfirmText}>Usar este valor</Text>
                                </Pressable>
                              </View>
                            ) : (
                              <Pressable style={styles.helperCancel} onPress={() => setShowHelper(false)}>
                                <Text style={styles.helperCancelText}>Voltar a escrever direto</Text>
                              </Pressable>
                            )}
                          </View>
                        )}

                        <Text style={styles.modalLabel}>Quanto pagaste no total? (Kz)</Text>
                        <TextInput
                          style={styles.modalInput}
                          keyboardType="numeric"
                          placeholder="Ex: 15000"
                          placeholderTextColor={theme.colors.outline}
                          value={totalPaid}
                          onChangeText={setTotalPaid}
                        />

                        {calculatedUnitCost > 0 && (
                          <View style={styles.resultHighlight}>
                            <Text style={styles.modalHint}>
                              Custo por {getUnitSuffix(product.unit, 1)}: {calculatedUnitCost.toLocaleString('pt-AO')} Kz
                            </Text>
                          </View>
                        )}
                      </>
                    )}
                  </>
                )}

                {modalType !== 'entrada' || reasonCategory !== 'compra' ? (
                  <>
                    <Text style={styles.modalLabel}>Quantidade</Text>
                    <View style={styles.inputWithMic}>
                      <TextInput
                        style={[styles.modalInput, styles.inputFlex]}
                        keyboardType="numeric"
                        placeholder="0"
                        placeholderTextColor={theme.colors.outline}
                        value={amount}
                        onChangeText={setAmount}
                      />
                      <VoiceInputButton onResult={handleVoiceAmount(setAmount)} size={44} />
                    </View>
                  </>
                ) : null}

                <View style={styles.modalActions}>
                  <Pressable style={styles.modalCancel} onPress={() => setModalType(null)}>
                    <Text style={styles.modalCancelText}>Cancelar</Text>
                  </Pressable>
                  <Pressable
                    style={[styles.modalConfirm, !reasonCategory && styles.modalConfirmDisabled]}
                    onPress={confirmMovement}
                    disabled={!reasonCategory}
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
                          <Pressable style={styles.pickerRow} onPress={() => handleLinkSupplier(item)}>
                            <Text style={styles.pickerRowText}>{item.name}</Text>
                            {item.phone && <Text style={styles.pickerPhoneText}>{item.phone}</Text>}
                          </Pressable>
                        )}
                      />
                    )}

                    <Pressable style={styles.newSupplierBtn} onPress={() => setShowNewSupplierForm(true)}>
                      <Plus size={18} color={theme.colors.primary} />
                      <Text style={styles.newSupplierBtnText}>Cadastrar novo fornecedor</Text>
                    </Pressable>
                  </>
                ) : (
                  <View style={styles.newSupplierForm}>
                    <Text style={styles.modalLabel}>Nome do fornecedor</Text>
                    <TextInput
                      style={styles.modalInput}
                      placeholder="Ex: João, Mercado do Kikolo"
                      placeholderTextColor={theme.colors.outline}
                      value={newSupplierName}
                      onChangeText={setNewSupplierName}
                      autoFocus
                    />

                    <Text style={styles.modalLabel}>Telefone (opcional)</Text>
                    <TextInput
                      style={styles.modalInput}
                      placeholder="9XX XXX XXX"
                      placeholderTextColor={theme.colors.outline}
                      keyboardType="phone-pad"
                      value={newSupplierPhone}
                      onChangeText={setNewSupplierPhone}
                    />
                    {phoneError && <Text style={{ color: theme.colors.error }}>Verificar o número de telefone</Text>}

                    <View style={styles.modalActions}>
                      <Pressable style={styles.modalCancel} onPress={() => setShowNewSupplierForm(false)}>
                        <Text style={styles.modalCancelText}>Voltar</Text>
                      </Pressable>
                      <Pressable
                        style={[styles.modalConfirm, !newSupplierName.trim() && styles.modalConfirmDisabled]}
                        onPress={handleCreateAndLinkSupplier}
                        disabled={!newSupplierName.trim() || creatingSupplier}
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

      <Modal visible={showPurchaseReceiptPrompt} transparent animationType="fade">
  <View style={styles.modalOverlay}>
    <View style={styles.receiptModalBox}>
      <Text style={styles.receiptTitle}>Comprovativo de Compra</Text>

      <View style={styles.receiptCard}>
        <Text style={styles.receiptSupplier}>{selectedSupplierForReceipt?.name ?? 'Fornecedor'}</Text>
        <Text style={styles.receiptDate}>
          {lastPurchase?.date.toLocaleDateString('pt-AO', { day: '2-digit', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
        </Text>

        <View style={styles.dashedDivider} />

        <View style={styles.receiptRow}>
          <Text style={styles.receiptLabel}>Produto</Text>
          <Text style={styles.receiptValue}>{lastPurchase?.productName}</Text>
        </View>
        <View style={styles.receiptRow}>
          <Text style={styles.receiptLabel}>Quantidade</Text>
          <Text style={styles.receiptValue}>{lastPurchase?.quantity} {lastPurchase?.unit}</Text>
        </View>
        <View style={styles.receiptRow}>
          <Text style={styles.receiptLabel}>Preço unitário</Text>
          <Text style={styles.receiptValue}>{lastPurchase?.unitCost.toLocaleString('pt-AO')} Kz</Text>
        </View>

        <View style={styles.dashedDivider} />

        <View style={styles.receiptTotalRow}>
          <Text style={styles.receiptTotalLabel}>Total Pago</Text>
          <Text style={styles.receiptTotalValue}>{lastPurchase?.total.toLocaleString('pt-AO')} Kz</Text>
        </View>
      </View>

      <View style={styles.receiptActions}>
        <Pressable style={styles.receiptSecondaryBtn} onPress={() => { setShowPurchaseReceiptPrompt(false); setLastPurchase(null); }}>
          <Text style={styles.receiptSecondaryText}>Fechar</Text>
        </Pressable>
        <Pressable style={styles.receiptPrimaryBtn} onPress={handleExportReceiptPDF} disabled={generatingReceipt}>
          {generatingReceipt ? (
            <ActivityIndicator size="small" color={theme.colors.onPrimary} />
          ) : (
            <>
              <FileDown size={16} color={theme.colors.onPrimary} />
              <Text style={styles.receiptPrimaryText}>Exportar PDF</Text>
            </>
          )}
        </Pressable>
      </View>
    </View>
  </View>
</Modal>

      <Modal visible={showSupplierSelectForReceipt} transparent animationType="fade">
        <Pressable style={styles.pickerOverlay} onPress={() => setShowSupplierSelectForReceipt(false)}>
          <Pressable style={styles.pickerBox} onPress={() => { }}>
            <Text style={styles.pickerTitle}>Qual fornecedor?</Text>
            <Text style={styles.modalSubtitle}>Para colocar no comprovativo de compra</Text>

            {suppliers.map((s) => (
              <Pressable
                key={s.id}
                style={styles.pickerRow}
                onPress={() => {
                  setSelectedSupplierForReceipt(s);
                  setShowSupplierSelectForReceipt(false);
                  setShowPurchaseReceiptPrompt(true);
                }}
              >
                <Text style={styles.pickerRowText}>{s.name}</Text>
              </Pressable>
            ))}

            <Pressable style={styles.pickerClose} onPress={() => { setShowSupplierSelectForReceipt(false); setShowPurchaseReceiptPrompt(true); }}>
              <Text style={styles.pickerCloseText}>Não sei / continuar sem indicar</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: theme.colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: theme.spacing.marginMobile,
    paddingTop: 40,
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
  headerTitle: {
    ...theme.typography.headlineMd,
    color: theme.colors.onBackground,
  },
  content: {
    paddingHorizontal: theme.spacing.marginMobile,
    paddingTop: theme.spacing.stackLg,
    paddingBottom: 40,
  },
  stockCard: {
    backgroundColor: theme.colors.surfaceContainerLowest,
    borderRadius: theme.rounded.lg,
    padding: theme.spacing.stackLg,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
    marginBottom: theme.spacing.stackLg,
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
    fontSize: 22,
  },
  priceLabel: {
    ...theme.typography.labelBold,
    color: theme.colors.onBackground,
    fontSize: 14,
  },
  actionRow: {
    flexDirection: 'row',
    gap: theme.spacing.gutter,
    marginBottom: theme.spacing.stackLg,
  },
  actionBtn: {
    flex: 1,
    height: 56, // Fat-Finger
    borderRadius: theme.rounded.full,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacing.stackSm,
  },
  actionEntrada: {
    backgroundColor: theme.colors.primary,
  },
  actionSaida: {
    backgroundColor: theme.colors.primaryContainer,
  },
  actionTextEntrada: {
    ...theme.typography.mobileAction,
    color: theme.colors.onPrimary,
    fontSize: 15,
  },
  actionTextSaida: {
    ...theme.typography.mobileAction,
    color: theme.colors.onPrimaryContainer,
    fontSize: 15,
  },
  sectionCard: {
    backgroundColor: theme.colors.surfaceContainerLowest,
    borderRadius: theme.rounded.default,
    padding: theme.spacing.stackMd,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
    marginBottom: theme.spacing.stackLg,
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
  },
  addSupplierBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  addSupplierText: {
    ...theme.typography.labelBold,
    color: theme.colors.primary,
  },
  supplierRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: theme.spacing.stackSm,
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
    padding: theme.spacing.stackSm,
  },
  movRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: theme.spacing.stackSm,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.surfaceContainer,
  },
  movLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.stackMd,
  },
  movIconCircle: {
    width: 36,
    height: 36,
    borderRadius: theme.rounded.full,
    justifyContent: 'center',
    alignItems: 'center',
  },
  movIconEntrada: {
    backgroundColor: 'rgba(46, 125, 50, 0.15)',
  },
  movIconSaida: {
    backgroundColor: theme.colors.errorContainer,
  },
  movReason: {
    ...theme.typography.labelBold,
    color: theme.colors.onBackground,
    textTransform: 'capitalize',
  },
  movDate: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
    fontSize: 12,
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
  emptyText: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
    textAlign: 'center',
    marginVertical: theme.spacing.stackSm,
  },
  pickerOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
    paddingBottom: theme.spacing.touchTargetMin
  },
  pickerBox: {
    backgroundColor: theme.colors.surfaceContainerLowest,
    borderTopLeftRadius: theme.rounded.xl,
    borderTopRightRadius: theme.rounded.xl,
    padding: theme.spacing.marginMobile,
    maxHeight: '70%',
  },
  pickerTitle: {
    ...theme.typography.headlineMd,
    color: theme.colors.onBackground,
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
  pickerPhoneText: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
    fontSize: 12,
  },
  pickerClose: {
    marginTop: theme.spacing.stackMd,
    height: 48,
    justifyContent: 'center',
    alignItems: 'center',
  },
  pickerCloseText: {
    ...theme.typography.labelBold,
    color: theme.colors.error,
  },
  editBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBox: {
    backgroundColor: theme.colors.surfaceContainerLowest,
    borderRadius: 20,
    padding: 20,
    width: '88%',
    maxHeight: '80%',
  },
  modalTitle: {
    color: theme.colors.onSurface,
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 12,
  },
  modalLabel: {
    color: theme.colors.onSurfaceVariant,
    fontSize: 13,
    marginTop: 2,
    marginBottom: 6,
  },
  reasonRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  reasonChip: {
    backgroundColor: theme.colors.surfaceContainer,
    borderRadius: 20,
    paddingVertical: 8,
    paddingHorizontal: 14,
  },
  reasonChipActive: {
    backgroundColor: theme.colors.primary,
  },
  reasonChipText: {
    color: theme.colors.onSurfaceVariant,
    fontSize: 13,
    fontWeight: '500',
  },
  reasonChipTextActive: {
    color: theme.colors.onPrimary,
    fontWeight: '700',
  },
  modalInput: {
    backgroundColor: theme.colors.surfaceContainer,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 16,
    color: theme.colors.onSurface,
  },
  modalHint: {
    color: theme.colors.primary,
    fontSize: 12,
    fontWeight: '600',
  },
  modalActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 20,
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
  modalSubtitle: {
    color: theme.colors.onSurfaceVariant,
    fontSize: 13,
    marginBottom: 16,
  },
  modalConfirm: {
    flex: 1,
    backgroundColor: theme.colors.primary,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  modalConfirmDisabled: {
    backgroundColor: theme.colors.surfaceContainer,
  },
  modalConfirmText: {
    color: theme.colors.onPrimary,
    fontSize: 14,
    fontWeight: '600',
  },
  pickerHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', },
  pickerEmpty: { paddingVertical: 6, alignItems: 'center' },
  newSupplierBtn: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    marginTop: 8,
    borderTopWidth: 1,
    borderTopColor: theme.colors.outlineVariant,
  },
  newSupplierBtnText: { color: theme.colors.primary, fontSize: 14, fontWeight: '600' },
  newSupplierForm: { gap: 4 },
  costModeRow: { flexDirection: 'row', gap: 8, marginTop: 8, marginBottom: 4 },
  costModeChip: { flex: 1, backgroundColor: theme.colors.surfaceContainer, borderRadius: 10, paddingVertical: 10, alignItems: 'center' },
  costModeChipActive: { backgroundColor: theme.colors.primary },
  costModeText: { color: theme.colors.onSurfaceVariant, fontSize: 12, fontWeight: '600', textAlign: 'center' },
  costModeTextActive: { color: theme.colors.onPrimary },
  helperToggle: { flexDirection: 'row', gap: 6, alignItems: 'center', paddingVertical: 10 },
  helperToggleText: { color: theme.colors.primary, fontSize: 13, fontWeight: '600' },
  helperBox: { backgroundColor: theme.colors.surfaceContainer, borderRadius: 12, padding: 12, marginBottom: 8 },
  helperHint: { color: theme.colors.onSurfaceVariant, fontSize: 12, marginBottom: 8 },
  helperRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  helperInput: { flex: 1, paddingVertical: 10 },
  helperTimes: { color: theme.colors.onSurfaceVariant, fontSize: 16 },
  helperResult: { color: theme.colors.primary, fontSize: 13, fontWeight: '700', marginTop: 8 },
  helperResultRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 },
  helperConfirmBtn: { flexDirection: 'row', gap: 4, alignItems: 'center', backgroundColor: theme.colors.primary, borderRadius: 8, paddingVertical: 6, paddingHorizontal: 10 },
  helperConfirmText: { color: theme.colors.onPrimary, fontSize: 12, fontWeight: '600' },
  helperCancel: { paddingVertical: 8, alignItems: 'center', marginTop: 4 },
  helperCancelText: { color: theme.colors.onSurfaceVariant, fontSize: 12 },
  resultHighlight: { backgroundColor: theme.colors.surfaceContainer, borderRadius: 10, padding: 10, marginTop: 4 },
  inputWithMic: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  inputFlex: { flex: 1 },
  previewBtn: { flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.surfaceContainer, borderRadius: 12, paddingVertical: 12, marginVertical: 10 },
  previewBtnText: { color: theme.colors.primary, fontSize: 14, fontWeight: '600' },
  receiptModalBox: { backgroundColor: theme.colors.surfaceContainerLowest, borderRadius: 20, padding: 20, width: '90%', maxHeight: '80%' },
receiptTitle: { color: theme.colors.onSurface, fontSize: 16, fontWeight: '700', marginBottom: 12, textAlign: 'center' },
receiptCard: { backgroundColor: theme.colors.surfaceContainerLow, borderRadius: 16, padding: 16 },
receiptSupplier: { color: theme.colors.onSurface, fontSize: 15, fontWeight: '600' },
receiptDate: { color: theme.colors.onSurfaceVariant, fontSize: 12, marginTop: 2 },
dashedDivider: { borderTopWidth: 1, borderColor: theme.colors.outlineVariant, borderStyle: 'dashed', marginVertical: 12 },
receiptRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
receiptLabel: { color: theme.colors.onSurfaceVariant, fontSize: 13 },
receiptValue: { color: theme.colors.onSurface, fontSize: 13, fontWeight: '500' },
receiptTotalRow: { flexDirection: 'row', justifyContent: 'space-between' },
receiptTotalLabel: { color: theme.colors.onSurfaceVariant, fontSize: 14 },
receiptTotalValue: { color: theme.colors.primary, fontSize: 18, fontWeight: '700' },
receiptActions: { flexDirection: 'row', gap: 10, marginTop: 16 },
receiptSecondaryBtn: { flex: 1, backgroundColor: theme.colors.surfaceContainer, borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
receiptSecondaryText: { color: theme.colors.onSurfaceVariant, fontSize: 14, fontWeight: '600' },
receiptPrimaryBtn: { flex: 1, flexDirection: 'row', gap: 6, backgroundColor: theme.colors.primary, borderRadius: 12, paddingVertical: 14, alignItems: 'center', justifyContent: 'center' },
receiptPrimaryText: { color: theme.colors.onPrimary, fontSize: 14, fontWeight: '600' },
});