import { DismissKeyboardView } from '@/src/components/DismissKeyboardView';
import { theme } from '@/src/constants/theme';
import { db } from '@/src/db/client';
import { CustomerRepository } from '@/src/repositories/customer.repository';
import { InvoiceRepository } from '@/src/repositories/invoice.repository';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle,
  ChevronRight,
  MessageCircle,
  Phone,
  Receipt,
} from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

const invoiceRepo = new InvoiceRepository(db);
const customerRepo = new CustomerRepository(db);

type Debt = {
  id: string;
  number: number;
  total: number;
  paidAmount: number;
  paymentStatus: string;
  createdAt: Date;
};

type Customer = {
  id: string;
  name: string;
  phone: string | null;
};

export default function CadernetaCliente() {
  const { customerId, action } = useLocalSearchParams<{ customerId: string; action?: string }>();
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [debts, setDebts] = useState<Debt[]>([]);
  const [payingInvoice, setPayingInvoice] = useState<Debt | null>(null);
  const [amount, setAmount] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async (isMounted: boolean) => {
    setLoading(true);
    try {
      const [c, d] = await Promise.all([
        customerRepo.findById(customerId),
        invoiceRepo.getDebtsForCustomer(customerId),
      ]);
      if (isMounted) {
        setCustomer(c);
        setDebts(d);
      }
    } catch (err) {
      console.error('Erro ao carregar dados do cliente:', err);
    } finally {
      if (isMounted) setLoading(false);
    }
  }, [customerId]);

  useFocusEffect(
    useCallback(() => {
      let isMounted = true;
      load(isMounted);

      return () => {
        isMounted = false;
      };
    }, [load])
  );

  // Se o utilizador veio com a flag action=pay, seleciona a primeira fatura pendente automaticamente
  useEffect(() => {
    if (action === 'pay' && debts.length > 0 && !payingInvoice) {
      const firstPending = debts[0];
      setPayingInvoice(firstPending);
      setAmount((firstPending.total - firstPending.paidAmount).toString());
    }
  }, [action, debts]);

  async function confirmPayment() {
    const value = Number(amount.replace(',', '.'));
    if (!payingInvoice || isNaN(value) || value <= 0 || submitting) return;

    const remaining = payingInvoice.total - payingInvoice.paidAmount;
    if (value > remaining) {
      Alert.alert('Valor Inválido', `O valor não pode ser superior à dívida pendente (${remaining.toLocaleString('pt-AO')} Kz).`);
      return;
    }

    setSubmitting(true);
    try {
      await invoiceRepo.registerPayment(payingInvoice.id, value);
      setAmount('');
      setPayingInvoice(null);
      await load(true);
    } catch {
      Alert.alert('Erro', 'Não foi possível registar o pagamento.');
    } finally {
      setSubmitting(false);
    }
  }

  function handleFillFullAmount() {
    if (!payingInvoice) return;
    const remaining = payingInvoice.total - payingInvoice.paidAmount;
    setAmount(remaining.toString());
  }

  async function handleSendReminder() {
    if (!customer) return;
    const totalOwed = debts.reduce((sum, d) => sum + (d.total - d.paidAmount), 0);
    const message = `Olá ${customer.name}, esperemos que esteja tudo bem! Passando para lembrar sobre o saldo pendente de Kz ${totalOwed.toLocaleString(
      'pt-AO'
    )} na caderneta. Qualquer dúvida estamos à disposição!`;

    await Share.share({ message });
  }

  if (loading || !customer) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={theme.colors.primary} />
      </View>
    );
  }

  const totalOwed = debts.reduce((sum, d) => sum + (d.total - d.paidAmount), 0);
  const totalOriginal = debts.reduce((sum, d) => sum + d.total, 0);
  const totalAlreadyPaid = totalOriginal - totalOwed;
  const progressPercent = totalOriginal > 0 ? (totalAlreadyPaid / totalOriginal) * 100 : 0;

  return (
    <View style={styles.container}>
      {/* 1. Topo com Voltar e Ações do Cliente */}
      <View style={styles.header}>
        <Pressable
          style={({ pressed }) => [styles.backBtn, pressed && { opacity: 0.8 }]}
          onPress={() => router.back()}
          hitSlop={12}
        >
          <ArrowLeft size={22} color={theme.colors.onBackground} />
        </Pressable>
        <Text style={styles.headerTitle} numberOfLines={1}>
          {customer.name}
        </Text>
        <View style={{ width: 40 }} />
      </View>

      <FlatList
        keyboardShouldPersistTaps="handled"
        data={debts}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          <>
            {/* 2. Card de Resumo Financeiro do Cliente */}
            <View style={styles.summaryCard}>
              <Text style={styles.summaryLabel}>Total Devido</Text>
              <Text style={styles.summaryValue}>
                Kz {totalOwed.toLocaleString('pt-AO')}
              </Text>

              {/* Barra Visual de Amortização */}
              {totalOriginal > 0 && (
                <View style={styles.progressContainer}>
                  <View style={styles.progressBarTrack}>
                    <View style={[styles.progressBarFill, { width: `${Math.min(progressPercent, 100)}%` }]} />
                  </View>
                  <Text style={styles.progressText}>
                    {totalAlreadyPaid.toLocaleString('pt-AO')} Kz já pagos de{' '}
                    {totalOriginal.toLocaleString('pt-AO')} Kz
                  </Text>
                </View>
              )}

              {/* Botões Rápida Chamada e Lembrete */}
              <View style={styles.contactActions}>
                {customer.phone && (
                  <Pressable
                    style={({ pressed }) => [styles.callBtn, pressed && { opacity: 0.85 }]}
                    onPress={() => Linking.openURL(`tel:${customer.phone}`)}
                  >
                    <Phone color={theme.colors.onPrimary} size={16} />
                    <Text style={styles.callBtnText}>Ligar</Text>
                  </Pressable>
                )}

                <Pressable
                  style={({ pressed }) => [styles.reminderBtn, pressed && { opacity: 0.85 }]}
                  onPress={handleSendReminder}
                >
                  <MessageCircle color={theme.colors.primary} size={16} />
                  <Text style={styles.reminderBtnText}>Enviar Lembrete</Text>
                </Pressable>
              </View>
            </View>

            <Text style={styles.sectionTitle}>Faturas Pendentes</Text>
          </>
        }
        ListEmptyComponent={
          <View style={styles.empty}>
            <View style={styles.emptyIconCircle}>
              <CheckCircle color="#2e7d32" size={36} />
            </View>
            <Text style={styles.emptyTitle}>Conta 100% Liquidada!</Text>
            <Text style={styles.emptySubtext}>
              Este cliente não possui nenhuma fatura pendente na caderneta.
            </Text>
          </View>
        }
        renderItem={({ item }) => {
          const remaining = item.total - item.paidAmount;
          const isPartial = item.paidAmount > 0;

          return (
            <View style={styles.invoiceCard}>
              <View style={styles.invoiceHeader}>
                <Pressable
                  style={({ pressed }) => [styles.invoiceInfo, pressed && { opacity: 0.8 }]}
                  onPress={() => router.push({ pathname: `/(tabs)/faturas/${item.id}` as any, params: { returnTo: `/mais/caderneta/${customerId}` } })}
                >
                  <Receipt size={20} color={theme.colors.primary} />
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
                </Pressable>

                <ChevronRight size={18} color={theme.colors.outline} />
              </View>

              {/* Detalhes de Pagamento Parcial */}
              <View style={styles.invoiceDetails}>
                <View>
                  <Text style={styles.detailLabel}>Falta Pagar</Text>
                  <Text style={styles.detailValue}>
                    Kz {remaining.toLocaleString('pt-AO')}
                  </Text>
                </View>

                {isPartial && (
                  <View style={styles.partialBadge}>
                    <AlertCircle size={12} color={theme.colors.tertiary} />
                    <Text style={styles.partialBadgeText}>
                      Pago {item.paidAmount.toLocaleString('pt-AO')} Kz
                    </Text>
                  </View>
                )}
              </View>

              {/* Botão de Amortização/Recebimento */}
              <Pressable
                style={({ pressed }) => [styles.payBtn, pressed && { opacity: 0.85 }]}
                onPress={() => {
                  setPayingInvoice(item);
                  setAmount(remaining.toString());
                }}
              >
                <Text style={styles.payBtnText}>
                  Receber {remaining.toLocaleString('pt-AO')} Kz
                </Text>
              </Pressable>
            </View>
          );
        }}
      />

      {/* 3. Modal para Registar Abatimento/Pagamento */}
      <Modal visible={!!payingInvoice} transparent animationType="fade">
        <DismissKeyboardView>
          <KeyboardAvoidingView
            style={{ flex: 1 }}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          >
            <View style={styles.modalOverlay}>
              <View style={styles.modalBox}>
                <Text style={styles.modalTitle}>Registar Pagamento</Text>
                <Text style={styles.modalSubtitle}>
                  Fatura #{payingInvoice?.number} — Falta{' '}
                  <Text style={styles.highlightText}>
                    {((payingInvoice?.total ?? 0) - (payingInvoice?.paidAmount ?? 0)).toLocaleString(
                      'pt-AO'
                    )}{' '}
                    Kz
                  </Text>
                </Text>

                <View style={styles.inputWrapper}>
                  <TextInput
                    style={styles.modalInput}
                    placeholder="Valor a receber (Kz)"
                    placeholderTextColor={theme.colors.outline}
                    keyboardType="numeric"
                    value={amount}
                    onChangeText={(text) => {
                      // Remove estritamente tudo o que não for número
                      const cleanDigits = text.replace(/\D/g, '');
                      setAmount(cleanDigits);
                    }}
                    autoFocus
                  />
                  <Pressable
                    style={({ pressed }) => [styles.fullPayChip, pressed && { opacity: 0.8 }]}
                    onPress={handleFillFullAmount}
                  >
                    <Text style={styles.fullPayChipText}>Total</Text>
                  </Pressable>
                </View>

                <View style={styles.modalActions}>
                  <Pressable
                    style={styles.modalCancel}
                    onPress={() => {
                      setPayingInvoice(null);
                      setAmount('');
                    }}
                  >
                    <Text style={styles.modalCancelText}>Cancelar</Text>
                  </Pressable>

                  <Pressable
                    style={({ pressed }) => [
                      styles.modalConfirm,
                      (!amount.trim() || Number(amount) <= 0 || submitting) && styles.btnDisabled,
                      pressed && { opacity: 0.85 },
                    ]}
                    onPress={confirmPayment}
                    disabled={!amount.trim() || Number(amount) <= 0 || submitting}
                  >
                    <Text style={styles.modalConfirmText}>
                      {submitting ? 'A guardar...' : 'Confirmar'}
                    </Text>
                  </Pressable>
                </View>
              </View>
            </View>
          </KeyboardAvoidingView>
        </DismissKeyboardView>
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
  headerTitle: {
    ...theme.typography.headlineMd,
    color: theme.colors.onBackground,
  },
  listContent: {
    paddingHorizontal: theme.spacing.marginMobile,
    paddingTop: theme.spacing.stackLg,
    paddingBottom: 40,
  },
  summaryCard: {
    backgroundColor: theme.colors.surfaceContainerLowest,
    borderRadius: theme.rounded.lg,
    padding: theme.spacing.stackLg,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
    marginBottom: theme.spacing.stackLg,
  },
  summaryLabel: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
  },
  summaryValue: {
    ...theme.typography.displayCurrency,
    color: theme.colors.primary,
    fontSize: 34,
    marginVertical: 2,
  },
  progressContainer: {
    marginVertical: theme.spacing.stackMd,
  },
  progressBarTrack: {
    height: 8,
    backgroundColor: theme.colors.surfaceContainerHigh,
    borderRadius: theme.rounded.full,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: '#2e7d32',
  },
  progressText: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
    fontSize: 12,
    marginTop: 6,
  },
  contactActions: {
    flexDirection: 'row',
    gap: theme.spacing.stackSm,
    marginTop: theme.spacing.stackSm,
  },
  callBtn: {
    flex: 1,
    height: 48,
    backgroundColor: theme.colors.primary,
    borderRadius: theme.rounded.full,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  callBtnText: {
    ...theme.typography.labelBold,
    color: theme.colors.onPrimary,
  },
  reminderBtn: {
    flex: 1,
    height: 48,
    backgroundColor: theme.colors.surfaceContainerLow,
    borderRadius: theme.rounded.full,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
  },
  reminderBtnText: {
    ...theme.typography.labelBold,
    color: theme.colors.primary,
  },
  sectionTitle: {
    ...theme.typography.headlineMd,
    color: theme.colors.onBackground,
    marginBottom: theme.spacing.stackMd,
  },
  invoiceCard: {
    backgroundColor: theme.colors.surfaceContainerLowest,
    borderRadius: theme.rounded.md,
    padding: theme.spacing.stackMd,
    marginBottom: theme.spacing.stackMd,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
  },
  invoiceHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.surfaceContainer,
    paddingBottom: theme.spacing.stackSm,
  },
  invoiceInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.stackSm,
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
  invoiceDetails: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginVertical: theme.spacing.stackMd,
  },
  detailLabel: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
    fontSize: 12,
  },
  detailValue: {
    ...theme.typography.headlineMd,
    color: theme.colors.primary,
    fontSize: 18,
  },
  partialBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.tertiaryContainer,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: theme.rounded.full,
    gap: 4,
  },
  partialBadgeText: {
    ...theme.typography.labelBold,
    color: theme.colors.onTertiaryContainer,
    fontSize: 11,
  },
  payBtn: {
    height: 48,
    backgroundColor: theme.colors.primary,
    borderRadius: theme.rounded.default,
    justifyContent: 'center',
    alignItems: 'center',
  },
  payBtnText: {
    ...theme.typography.mobileAction,
    color: theme.colors.onPrimary,
    fontSize: 14,
  },
  empty: {
    paddingVertical: 40,
    alignItems: 'center',
    gap: theme.spacing.stackSm,
  },
  emptyIconCircle: {
    width: 64,
    height: 64,
    borderRadius: theme.rounded.full,
    backgroundColor: theme.colors.surfaceContainerLow,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: theme.spacing.stackSm,
  },
  emptyTitle: {
    ...theme.typography.headlineMd,
    color: theme.colors.onBackground,
  },
  emptySubtext: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
    textAlign: 'center',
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
  modalSubtitle: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
  },
  highlightText: {
    ...theme.typography.labelBold,
    color: theme.colors.primary,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.surfaceContainer,
    borderRadius: theme.rounded.default,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
    paddingRight: 6,
  },
  modalInput: {
    flex: 1,
    ...theme.typography.bodyLg,
    color: theme.colors.onBackground,
    paddingHorizontal: theme.spacing.stackMd,
    height: 52,
  },
  fullPayChip: {
    backgroundColor: theme.colors.primaryContainer,
    paddingHorizontal: theme.spacing.stackMd,
    paddingVertical: 8,
    borderRadius: theme.rounded.sm,
  },
  fullPayChipText: {
    ...theme.typography.labelBold,
    color: theme.colors.onPrimaryContainer,
    fontSize: 12,
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: theme.spacing.stackMd,
    marginTop: theme.spacing.stackSm,
  },
  modalCancel: {
    paddingVertical: theme.spacing.stackSm,
    paddingHorizontal: theme.spacing.stackMd,
  },
  modalCancelText: {
    ...theme.typography.labelBold,
    color: theme.colors.outline,
  },
  modalConfirm: {
    backgroundColor: theme.colors.primary,
    paddingVertical: theme.spacing.stackSm,
    paddingHorizontal: theme.spacing.stackLg,
    borderRadius: theme.rounded.default,
  },
  btnDisabled: {
    opacity: 0.5,
  },
  modalConfirmText: {
    ...theme.typography.labelBold,
    color: theme.colors.onPrimary,
  },
});