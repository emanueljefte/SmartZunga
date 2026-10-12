import { AlertConfig, AppAlertModal } from '@/src/components/AppAlertModal';
import { theme } from '@/src/constants/theme';
import { db } from '@/src/db/client';
import { CustomerRepository } from '@/src/repositories/customer.repository';
import { InvoiceRepository } from '@/src/repositories/invoice.repository';
import { ProductSupplierRepository } from '@/src/repositories/product-supplier.repository';
import { ProductRepository } from '@/src/repositories/product.repository';
import { formatAngolaPhone, isValidAngolaPhone } from '@/src/utils/validation';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import {
  ArrowLeft,
  Check,
  ChevronRight,
  FileText,
  MessageSquare,
  Package,
  Phone,
  Plus,
  Trash2,
  Truck,
  User,
  X,
} from 'lucide-react-native';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Linking,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const customerRepo = new CustomerRepository(db);
const invoiceRepo = new InvoiceRepository(db);
const productSupplierRepo = new ProductSupplierRepository(db);
const productRepo = new ProductRepository(db);

type Customer = {
  id: string;
  type: 'cliente' | 'fornecedor';
  name: string;
  phone: string | null;
  photoUri?: string | null;
};

type Invoice = {
  id: string;
  number: number;
  total: number;
  createdAt: Date;
};

type ProductLink = { id: string; name: string; unit: string; photoUri: string | null };

export default function ClienteDetalhe() {
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string; }>();
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);

  const [linkedProducts, setLinkedProducts] = useState<ProductLink[]>([]);
  const [showProductPicker, setShowProductPicker] = useState(false);
  const [availableProducts, setAvailableProducts] = useState<ProductLink[]>([]);

  const phoneError = phone.length > 0 && !isValidAngolaPhone(phone);

  // Estado para o alerta customizado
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

  useFocusEffect(
    useCallback(() => {
      load();
    }, [id])
  );

  async function load() {
    setLoading(true);
    const [c, inv] = await Promise.all([
      customerRepo.findById(id),
      invoiceRepo.findByCustomer(id),
    ]);
    setCustomer(c);
    setName(c?.name ?? '');
    setPhone(c?.phone ? formatAngolaPhone(c.phone) : '');
    setInvoices(inv);

    if (c?.type === 'fornecedor') {
      const products = await productSupplierRepo.getProductsForSupplierDetailed(id);
      setLinkedProducts(products);
    }

    setLoading(false);
  }

  async function handleSave() {
    if (!name.trim() || saving || phoneError) return;
    setSaving(true);
    try {
      await customerRepo.update(id, {
        name: name.trim(),
        phone: phone.length > 0 ? phone.replace(/\D/g, '') : undefined,
      });
    } catch {
      Alert.alert('Erro', 'Não foi possível atualizar as informações.');
    } finally {
      setSaving(false);
    }
  }

  function handleDelete() {
    customerRepo.canDelete(id).then((canDelete) => {
      if (!canDelete) {


        showAlert(
          'Não é possível eliminar',
          `${customer?.name} ainda tem dívidas por pagar. Recebe primeiro o valor em falta, ou verifica na Caderneta.`,
          'warning',
          'Ver Caderneta',
          () => router.push(`/(tabs)/mais/caderneta/${id}`),
          true
        );
        return;
      }

      showAlert(
        'Remover Contacto',
        `Tens a certeza que desejas remover ${customer?.name}?`, 'danger',
        'Eliminar',
        async () => {
          await customerRepo.softDelete(id);
          router.back();
        },
        true
      );

    });
  }

  async function openProductPicker() {
    const all = await productRepo.findAll();
    setAvailableProducts(all.filter((p) => !linkedProducts.some((lp) => lp.id === p.id)));
    setShowProductPicker(true);
  }

  async function handleLinkProduct(productId: string) {
    await productSupplierRepo.link(productId, id);
    setShowProductPicker(false);
    load();
  }

  async function handleUnlinkProduct(productId: string) {
    await productSupplierRepo.unlink(productId, id);
    load();
  }

  const handleCall = () => {
    if (phone) Linking.openURL(`tel:${phone.replace(/\D/g, '')}`);
  };

  const handleMessage = () => {
    if (phone) {
      const cleaned = phone.replace(/\D/g, '');
      Linking.openURL(`https://wa.me/${cleaned}`);
    }
  };

  if (loading || !customer) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={theme.colors.primary} />
      </View>
    );
  }

  const totalSpent = invoices.reduce((sum, i) => sum + i.total, 0);
  const isCliente = customer.type === 'cliente';

  return (
    <View style={styles.container}>
      {/* 1. Header do Ecrã ajustado para Safe Area */}
      <View
        style={[
          styles.header,
          { paddingTop: Math.max(insets.top, 16) },
        ]}
      >
        <Pressable style={styles.backBtn} onPress={() => router.back()} hitSlop={12}>
          <ArrowLeft size={22} color={theme.colors.onBackground} />
        </Pressable>
        <Text style={styles.headerTitle}>
          {isCliente ? 'Detalhes do Cliente' : 'Detalhes do Fornecedor'}
        </Text>
        <Pressable style={styles.deleteHeaderBtn} onPress={handleDelete} hitSlop={12}>
          <Trash2 size={20} color={theme.colors.error} />
        </Pressable>
      </View>

      <FlatList
        keyboardShouldPersistTaps="handled"
        style={styles.container}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom, 16) + 40 },
        ]}
        data={invoices}
        keyExtractor={(item) => item.id}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          <>
            {/* 2. Topo Visual com Avatar e Ações Rápidas */}
            <View style={styles.profileCard}>
              <View style={styles.avatarWrapper}>
                <View style={[styles.avatarCircle, !isCliente && styles.avatarCircleFornecedor]}>
                  {isCliente ? (
                    <User size={32} color={theme.colors.onPrimary} />
                  ) : (
                    <Truck size={32} color={theme.colors.onPrimary} />
                  )}
                </View>
                <View style={styles.badgeType}>
                  <Text style={styles.badgeTypeText}>
                    {isCliente ? 'Cliente' : 'Fornecedor'}
                  </Text>
                </View>
              </View>

              {/* Botões Rápidos de Chamada e Mensagem */}
              {phone ? (
                <View style={styles.quickContactRow}>
                  <Pressable style={styles.contactBtn} onPress={handleCall}>
                    <Phone size={18} color={theme.colors.primary} />
                    <Text style={styles.contactBtnText}>Ligar</Text>
                  </Pressable>

                  <Pressable style={styles.contactBtn} onPress={handleMessage}>
                    <MessageSquare size={18} color={theme.colors.tertiary} />
                    <Text style={styles.contactBtnText}>WhatsApp</Text>
                  </Pressable>
                </View>
              ) : null}
            </View>

            {/* 3. Form de Edição */}
            <View style={styles.formCard}>
              <View style={styles.inputGroup}>
                <Text style={styles.label}>Nome</Text>
                <TextInput
                  style={styles.input}
                  value={name}
                  onChangeText={setName}
                  onBlur={handleSave}
                  placeholder="Nome do contacto"
                  placeholderTextColor={theme.colors.outline}
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.label}>Telefone</Text>
                <TextInput
                  style={[styles.input, phoneError && styles.inputError]}
                  value={phone}
                  onChangeText={(text) => setPhone(formatAngolaPhone(text))}
                  onBlur={handleSave}
                  keyboardType="phone-pad"
                  placeholder="9XX XXX XXX"
                  placeholderTextColor={theme.colors.outline}
                  maxLength={11}
                />
                {phoneError && (
                  <Text style={styles.errorText}>
                    Número deve ter 9 dígitos e começar com 9
                  </Text>
                )}
              </View>
            </View>

            {!isCliente && (
              <View style={styles.formCard}>
                <View style={styles.sectionHeaderRow}>
                  <Text style={styles.label}>Produtos que Fornece</Text>
                  <Pressable style={styles.linkProductBtn} onPress={openProductPicker}>
                    <Plus size={16} color={theme.colors.primary} />
                    <Text style={styles.linkProductBtnText}>Vincular</Text>
                  </Pressable>
                </View>

                {linkedProducts.length === 0 ? (
                  <Text style={styles.emptyText}>Nenhum produto vinculado ainda</Text>
                ) : (
                  linkedProducts.map((p) => (
                    <View key={p.id} style={styles.linkedProductRow}>
                      {p.photoUri ? (
                        <Image source={{ uri: p.photoUri }} style={styles.linkedProductThumb} />
                      ) : (
                        <View style={styles.linkedProductThumbPlaceholder}>
                          <Package size={16} color={theme.colors.outline} />
                        </View>
                      )}
                      <Text style={styles.linkedProductName}>{p.name}</Text>
                      <Pressable onPress={() => handleUnlinkProduct(p.id)} hitSlop={8}>
                        <X size={16} color={theme.colors.error} />
                      </Pressable>
                    </View>
                  ))
                )}
              </View>
            )}

            {/* 4. Resumo de Vendas/Compras */}
            {isCliente && invoices.length > 0 && (
              <View style={styles.summaryCard}>
                <Text style={styles.summaryLabel}>Total Acumulado em Compras</Text>
                <Text style={styles.summaryValue}>
                  Kz {totalSpent.toLocaleString('pt-AO')}
                </Text>
              </View>
            )}

            {/* 5. Título da Seção do Histórico */}
            <Text style={styles.sectionTitle}>
              {isCliente ? 'Faturas Emitidas' : 'Histórico de Compras'}
            </Text>

            {invoices.length === 0 && (
              <View style={styles.emptyBox}>
                <FileText size={32} color={theme.colors.outline} />
                <Text style={styles.emptyText}>Nenhum registo associado ainda</Text>
              </View>
            )}
          </>
        }
        renderItem={({ item }) => (
          <Pressable
            style={styles.invoiceCard}
            onPress={() => router.push({pathname: `/(tabs)/faturas/${item.id}`as any, params: {returnTo: `/mais/clientes/${id}`}})}
          >
            <View style={styles.invoiceLeft}>
              <View style={styles.iconCircle}>
                <FileText color={theme.colors.primary} size={18} />
              </View>
              <View>
                <Text style={styles.invoiceNumber}>Fatura #{item.number}</Text>
                <Text style={styles.invoiceDate}>
                  {new Date(item.createdAt).toLocaleDateString('pt-AO', {
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric',
                  })}
                </Text>
              </View>
            </View>

            <View style={styles.invoiceRight}>
              <Text style={styles.invoiceTotal}>
                Kz {item.total.toLocaleString('pt-AO')}
              </Text>
              <ChevronRight size={16} color={theme.colors.outline} />
            </View>
          </Pressable>
        )}
        ListFooterComponent={
          <View style={styles.footerActions}>
            <Pressable
              style={[
                styles.saveBtn,
                (!name.trim() || phoneError || saving) && styles.saveBtnDisabled,
              ]}
              onPress={async () => {
                await handleSave();
                router.back();
              }}
              disabled={!name.trim() || phoneError || saving}
            >
              <Text style={styles.saveBtnText}>
                {saving ? 'A guardar...' : 'Guardar Alterações'}
              </Text>
              <Check size={18} color={theme.colors.onPrimary} />
            </Pressable>
          </View>
        }
      />

      <Modal visible={showProductPicker} transparent animationType="slide">
        <Pressable style={styles.pickerOverlay} onPress={() => setShowProductPicker(false)}>
          <Pressable
            style={[
              styles.pickerBox,
              { paddingBottom: Math.max(insets.bottom, 20) },
            ]}
            onPress={() => { }}
          >
            <Text style={styles.pickerTitle}>Vincular Produto</Text>

            {availableProducts.length === 0 ? (
              <Text style={styles.emptyText}>
                Todos os produtos já estão vinculados a este fornecedor.
              </Text>
            ) : (
              <FlatList
                keyboardShouldPersistTaps="handled"
                data={availableProducts}
                keyExtractor={(item) => item.id}
                style={{ maxHeight: 320 }}
                renderItem={({ item }) => (
                  <Pressable style={styles.pickerRow} onPress={() => handleLinkProduct(item.id)}>
                    <Text style={styles.pickerRowText}>{item.name}</Text>
                  </Pressable>
                )}
              />
            )}

            <Pressable style={styles.pickerClose} onPress={() => setShowProductPicker(false)}>
              <Text style={styles.pickerCloseText}>Fechar</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>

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
  deleteHeaderBtn: {
    width: 40,
    height: 40,
    borderRadius: theme.rounded.full,
    backgroundColor: theme.colors.errorContainer,
    justifyContent: 'center',
    alignItems: 'center',
  },
  content: {
    paddingHorizontal: theme.spacing.marginMobile,
    paddingTop: theme.spacing.stackLg,
  },
  profileCard: {
    alignItems: 'center',
    backgroundColor: theme.colors.surfaceContainerLowest,
    borderRadius: theme.rounded.lg,
    padding: theme.spacing.stackLg,
    marginBottom: theme.spacing.stackLg,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
  },
  avatarWrapper: {
    alignItems: 'center',
    marginBottom: theme.spacing.stackMd,
  },
  avatarCircle: {
    width: 72,
    height: 72,
    borderRadius: theme.rounded.full,
    backgroundColor: theme.colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarCircleFornecedor: {
    backgroundColor: theme.colors.tertiary,
  },
  badgeType: {
    backgroundColor: theme.colors.surfaceContainerHigh,
    paddingHorizontal: 10,
    paddingVertical: 2,
    borderRadius: theme.rounded.full,
    marginTop: -10,
  },
  badgeTypeText: {
    ...theme.typography.labelBold,
    color: theme.colors.onSurfaceVariant,
    fontSize: 11,
  },
  quickContactRow: {
    flexDirection: 'row',
    gap: theme.spacing.stackMd,
    width: '100%',
    marginTop: theme.spacing.stackSm,
  },
  contactBtn: {
    flex: 1,
    height: 44,
    borderRadius: theme.rounded.default,
    backgroundColor: theme.colors.surfaceContainerLow,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
  },
  contactBtnText: {
    ...theme.typography.labelBold,
    color: theme.colors.onBackground,
    fontSize: 13,
  },
  formCard: {
    backgroundColor: theme.colors.surfaceContainerLowest,
    borderRadius: theme.rounded.lg,
    padding: theme.spacing.stackLg,
    marginBottom: theme.spacing.stackLg,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
  },
  inputGroup: {
    marginBottom: theme.spacing.stackMd,
  },
  label: {
    ...theme.typography.labelBold,
    color: theme.colors.onBackground,
    marginBottom: theme.spacing.stackSm,
  },
  input: {
    ...theme.typography.bodyLg,
    color: theme.colors.onBackground,
    backgroundColor: theme.colors.surfaceContainer,
    borderRadius: theme.rounded.default,
    paddingHorizontal: theme.spacing.stackMd,
    height: 52,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
  },
  inputError: {
    borderColor: theme.colors.error,
  },
  errorText: {
    color: theme.colors.error,
    fontSize: 12,
    marginTop: 4,
  },
  summaryCard: {
    backgroundColor: theme.colors.surfaceContainerLowest,
    borderRadius: theme.rounded.lg,
    padding: theme.spacing.stackLg,
    marginBottom: theme.spacing.stackLg,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
  },
  summaryLabel: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
    fontSize: 13,
  },
  summaryValue: {
    ...theme.typography.displayCurrency,
    color: theme.colors.primary,
    fontSize: 28,
    marginTop: 4,
  },
  sectionTitle: {
    ...theme.typography.headlineMd,
    color: theme.colors.onBackground,
    marginBottom: theme.spacing.stackMd,
  },
  emptyBox: {
    paddingVertical: 32,
    alignItems: 'center',
    gap: theme.spacing.stackSm,
    backgroundColor: theme.colors.surfaceContainerLowest,
    borderRadius: theme.rounded.md,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
    marginBottom: theme.spacing.stackLg,
  },
  invoiceCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: theme.colors.surfaceContainerLowest,
    borderRadius: theme.rounded.md,
    padding: theme.spacing.stackMd,
    marginBottom: theme.spacing.stackSm,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
  },
  invoiceLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.stackMd,
  },
  iconCircle: {
    width: 38,
    height: 38,
    borderRadius: theme.rounded.full,
    backgroundColor: theme.colors.surfaceContainerLow,
    justifyContent: 'center',
    alignItems: 'center',
  },
  invoiceNumber: {
    ...theme.typography.labelBold,
    color: theme.colors.onBackground,
  },
  invoiceDate: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
    fontSize: 12,
  },
  invoiceRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  invoiceTotal: {
    ...theme.typography.labelBold,
    color: theme.colors.primary,
    fontSize: 15,
  },
  footerActions: {
    marginTop: theme.spacing.stackLg,
  },
  saveBtn: {
    height: 56,
    backgroundColor: theme.colors.primary,
    borderRadius: theme.rounded.full,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: theme.spacing.stackSm,
  },
  saveBtnDisabled: {
    backgroundColor: theme.colors.surfaceContainerHigh,
  },
  saveBtnText: {
    ...theme.typography.mobileAction,
    color: theme.colors.onPrimary,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  linkProductBtn: { flexDirection: 'row', gap: 4, alignItems: 'center' },
  linkProductBtnText: { color: theme.colors.primary, fontSize: 13, fontWeight: '600' },
  linkedProductRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: theme.colors.outlineVariant,
  },
  linkedProductThumb: { width: 32, height: 32, borderRadius: 8 },
  linkedProductThumbPlaceholder: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: theme.colors.surfaceContainer,
    alignItems: 'center',
    justifyContent: 'center',
  },
  linkedProductName: { flex: 1, color: theme.colors.onSurface, fontSize: 14 },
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
    maxHeight: '75%',
  },
  pickerTitle: {
    color: theme.colors.onSurface,
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 12,
  },
  pickerRow: {
    paddingVertical: 14,
    borderTopWidth: 1,
    borderTopColor: theme.colors.outlineVariant,
  },
  pickerRowText: {
    color: theme.colors.onSurface,
    fontSize: 15,
  },
  pickerClose: {
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 8,
  },
  pickerCloseText: {
    color: theme.colors.onSurfaceVariant,
    fontSize: 14,
    fontWeight: '600',
  },
  emptyText: {
    color: theme.colors.onSurfaceVariant,
    fontSize: 13,
    fontStyle: 'italic',
    paddingVertical: 12,
  },
});