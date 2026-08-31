import { theme } from '@/src/constants/theme';
import { db } from '@/src/db/client';
import { InvoiceRepository } from '@/src/repositories/invoice.repository';
import { getSettingValue } from '@/src/repositories/settings.repository';
import * as Print from 'expo-print';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { AlertTriangle, CheckCircle, Clock, FileDown, Share2 } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

const invoiceRepo = new InvoiceRepository(db);

type InvoiceItem = {
  id: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  subtotal: number;
};

type InvoiceDetail = {
  id: string;
  number: number;
  total: number;
  createdAt: Date;
  status: string;
  items: InvoiceItem[];
  paymentStatus: 'pago' | 'caderneta' | 'parcial';
  paidAmount: number;
  customerName: string | null;
};

export default function FaturaDetalhe() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [invoice, setInvoice] = useState<InvoiceDetail | null>(null);
  const [businessName, setBusinessName] = useState('');
  const [generatingPdf, setGeneratingPdf] = useState(false);
  const [showReturnModal, setShowReturnModal] = useState(false);
  const [returnItem, setReturnItem] = useState<InvoiceItem | null>(null);
  const [returnQty, setReturnQty] = useState('');
  const [returnType, setReturnType] = useState<'dinheiro' | 'troca'>('dinheiro');

  useFocusEffect(
    useCallback(() => {
      invoiceRepo.findWithItems(id).then(setInvoice);
      getSettingValue('business_name').then((v) => setBusinessName(v ?? ''));
    }, [id])
  );

  if (!invoice) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={theme.colors.primary} />
      </View>
    );
  }

  // Partilha Rápida via Texto
  async function handleShareText() {
    if (!invoice) return

    const lines = invoice.items.map((i) => `${i.quantity}x ${i.productName} — ${i.subtotal.toLocaleString('pt-AO')} Kz`).join('\n');

    const paymentLine = invoice.paymentStatus === 'pago'
      ? `Total: ${invoice.total.toLocaleString('pt-AO')} Kz`
      : `Valor: ${invoice.total.toLocaleString('pt-AO')} Kz\nPago: ${invoice.paidAmount.toLocaleString('pt-AO')} Kz\nFalta: ${(invoice.total - invoice.paidAmount).toLocaleString('pt-AO')} Kz`;

    await Share.share({
      message: `🧾 ${businessName || 'SmartZunga'}\nFatura #${invoice?.number}\n\n${lines}\n\n${paymentLine}`,
    });
  }

  async function handleConfirmReturn() {
    if (!returnItem) return;
    const qty = Number(returnQty);
    if (qty <= 0 || qty > returnItem.quantity) return;

    const refundAmount = returnType === 'dinheiro' ? qty * returnItem.unitPrice : 0;
    await invoiceRepo.processReturn(invoice!.id, returnItem.id, qty, refundAmount);
    setShowReturnModal(false);
    // recarregar fatura
  }

  // Geração e Partilha de PDF Formatado
  async function handleExportPDF() {
    if (!invoice) return

    try {
      setGeneratingPdf(true);

      const itemsHtml = invoice?.items
        .map(
          (i) => `
          <tr>
            <td style="padding: 8px 0; border-bottom: 1px dashed #eee;">${i.quantity}x ${i.productName}</td>
            <td style="padding: 8px 0; border-bottom: 1px dashed #eee; text-align: right;">${i.subtotal.toLocaleString('pt-AO')} Kz</td>
          </tr>
        `
        )
        .join('');

      const htmlContent = `
        <!DOCTYPE html>
        <html>
          <head>
            <meta charset="utf-8">
            <style>
              body {
                font-family: 'Helvetica', sans-serif;
                padding: 0;
                margin: 0;
                color: #1c1b1b;
                display: flex;
                justify-content: center;
              }
              .receipt-container {
                width: 100%;
                max-width: 380px; /* imita largura de recibo físico, mesmo em papel A4 */
                padding: 24px 20px;
              }
              .header { text-align: center; margin-bottom: 20px; }
              .title { font-size: 20px; font-weight: bold; margin: 0; color: #a63b00; }
              .subtitle { font-size: 14px; color: #594138; margin-top: 4px; }
              .divider { border-top: 2px dashed #8d7166; margin: 15px 0; }
              table { width: 100%; border-collapse: collapse; margin-bottom: 15px; }
              .total-row { font-size: 18px; font-weight: bold; text-align: right; }
              .footer { text-align: center; font-size: 12px; color: #8d7166; margin-top: 30px; }
            </style>
          </head>
          <body>
            <div class="receipt-container">
            <div class="header">
              <div class="title">${businessName || 'SmartZunga'}</div>
              <div class="subtitle">Comprovativo de Venda</div>
              <div class="subtitle">Fatura #${invoice.number}</div>
              <div class="subtitle">${new Date(invoice.createdAt).toLocaleDateString('pt-AO', {
        day: '2-digit',
        month: 'long',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })}</div>
            </div>

            <div class="divider"></div>

            <table>
              <tbody>
                ${itemsHtml}
              </tbody>
            </table>

            <div class="divider"></div>

            <div class="total-row">
              Valor: ${invoice.total.toLocaleString('pt-AO')} Kz
            </div>
            ${invoice.paymentStatus !== 'pago' ? `
              <div style="font-size: 14px; color: #594138; text-align: right; margin-top: 4px;">
                Pago: ${invoice.paidAmount.toLocaleString('pt-AO')} Kz
              </div>
              <div style="font-size: 14px; color: #ba1a1a; text-align: right; margin-top: 2px;">
                Falta: ${(invoice.total - invoice.paidAmount).toLocaleString('pt-AO')} Kz
              </div>
            ` : ''}
            </div>
          </body>
        </html>
      `;

      const { uri } = await Print.printToFileAsync({ html: htmlContent });
      
      // const dateLabel = invoice.createdAt.toLocaleDateString('pt-AO', { day: '2-digit', month: '2-digit' }).replace('/', '-');
      // const fileName = `Fatura_${invoice.number}_${dateLabel}.pdf`;
      // const newUri = `${uri.substring(0, uri.lastIndexOf('/') + 1)}${fileName}`;

      // const file = new File(uri);
      // file.move(new File(newUri));

      await Sharing.shareAsync(uri, { UTI: '.pdf', mimeType: 'application/pdf' });
    } catch (error) {
      Alert.alert('Erro', 'Não foi possível gerar o PDF da fatura.');
    } finally {
      setGeneratingPdf(false);
    }
  }

  // Helper para Badge do Estado de Pagamento
  const renderPaymentBadge = () => {
    switch (invoice.paymentStatus) {
      case 'pago':
        return (
          <View style={[styles.statusBadge, styles.badgeSuccess]}>
            <CheckCircle size={14} color={theme.colors.onPrimary} />
            <Text style={styles.statusBadgeText}>Pago na totalidade</Text>
          </View>
        );
      case 'caderneta':
        return (
          <View style={[styles.statusBadge, styles.badgeWarning]}>
            <Clock size={14} color={theme.colors.onTertiaryContainer} />
            <Text style={[styles.statusBadgeText, { color: theme.colors.onTertiaryContainer }]}>
              Registado na Caderneta (A receber)
            </Text>
          </View>
        );
      case 'parcial':
        const missing = invoice.total - invoice.paidAmount;
        return (
          <View style={[styles.statusBadge, styles.badgeDanger]}>
            <AlertTriangle size={14} color={theme.colors.onErrorContainer} />
            <Text style={[styles.statusBadgeText, { color: theme.colors.onErrorContainer }]}>
              Parcial — Falta {missing.toLocaleString('pt-AO')} Kz
            </Text>
          </View>
        );
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.textTitle}>Fatura de Venda Emitida</Text>
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Recibo Visual */}
        <View style={styles.receiptCard}>
          {/* Topo do Recibo */}
          <Text style={styles.businessName}>{businessName || 'SmartZunga'}</Text>
          <Text style={styles.invoiceNumber}>Fatura #{invoice.number}</Text>
          {invoice.customerName && (
            <Text style={styles.customerNameText}>Cliente: {invoice.customerName}</Text>
          )}
          <Text style={styles.date}>
            {new Date(invoice.createdAt).toLocaleDateString('pt-AO', {
              day: '2-digit',
              month: 'long',
              year: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
            })}
          </Text>

          {/* Badge do Pagamento */}
          <View style={styles.badgeWrapper}>{renderPaymentBadge()}</View>

          <View style={styles.dashedDivider} />

          {/* Itens do Recibo */}
          <View style={styles.itemsList}>
            {invoice.items.map((item) => (
              <View key={item.id} style={styles.itemRow}>
                <View style={styles.itemInfo}>
                  <Text style={styles.itemName}>{item.productName}</Text>
                  <Text style={styles.itemMeta}>
                    {item.quantity} x {item.unitPrice.toLocaleString('pt-AO')} Kz
                  </Text>
                </View>
                <Text style={styles.itemSubtotal}>{item.subtotal.toLocaleString('pt-AO')} Kz</Text>
              </View>
            ))}
          </View>

          <View style={styles.dashedDivider} />

          {/* Total do Recibo */}
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>Valor da Fatura</Text>
            <Text style={styles.totalValue}>{invoice.total.toLocaleString('pt-AO')} Kz</Text>
          </View>

          {invoice.paymentStatus !== 'pago' && (
            <>
              <View style={styles.totalRowSecondary}>
                <Text style={styles.totalLabelSecondary}>Pago agora</Text>
                <Text style={styles.totalValueSecondary}>{invoice.paidAmount.toLocaleString('pt-AO')} Kz</Text>
              </View>
              <View style={styles.totalRowSecondary}>
                <Text style={[styles.totalLabelSecondary, styles.pendingLabel]}>Falta receber</Text>
                <Text style={[styles.totalValueSecondary, styles.pendingValue]}>
                  {(invoice.total - invoice.paidAmount).toLocaleString('pt-AO')} Kz
                </Text>
              </View>
            </>
          )}

          <Text style={styles.receiptFooter}>Obrigado pela preferência! 👋</Text>
        </View>
      </ScrollView>

      {/* Barra de Ações Inferior (Fat-Finger Friendly - 56px) */}
      <View style={styles.footerBar}>
        {/* <Pressable style={styles.returnBtn} onPress={() => setShowReturnModal(true)}>
          <RotateCcw size={16} color={theme.colors.error} />
          <Text style={styles.returnBtnText}>Registar Devolução</Text>
        </Pressable> */}

        <Pressable
          style={styles.secondaryActionBtn}
          onPress={handleShareText}
          disabled={generatingPdf}
        >
          <Share2 color={theme.colors.onPrimaryContainer} size={18} />
          <Text style={styles.secondaryActionText}>Partilhar</Text>
        </Pressable>

        <Pressable
          style={styles.primaryActionBtn}
          onPress={handleExportPDF}
          disabled={generatingPdf}
        >
          {generatingPdf ? (
            <ActivityIndicator size="small" color={theme.colors.onPrimary} />
          ) : (
            <>
              <FileDown color={theme.colors.onPrimary} size={18} />
              <Text style={styles.primaryActionText}>Exportar PDF</Text>
            </>
          )}
        </Pressable>
      </View>

      <Modal visible={showReturnModal} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>Registar Devolução</Text>
            <Text style={styles.modalSubtitle}>{returnItem?.productName}</Text>

            <Text style={styles.modalLabel}>Quantidade devolvida</Text>
            <TextInput style={styles.modalInput} keyboardType="numeric" value={returnQty} onChangeText={setReturnQty} placeholder="0" placeholderTextColor={theme.colors.outline} />

            <View style={styles.typeRow}>
              <Pressable style={[styles.typeChip, returnType === 'dinheiro' && styles.typeChipActive]} onPress={() => setReturnType('dinheiro')}>
                <Text style={[styles.typeChipText, returnType === 'dinheiro' && styles.typeChipTextActive]}>Devolvi o dinheiro</Text>
              </Pressable>
              <Pressable style={[styles.typeChip, returnType === 'troca' && styles.typeChipActive]} onPress={() => setReturnType('troca')}>
                <Text style={[styles.typeChipText, returnType === 'troca' && styles.typeChipTextActive]}>Troquei por outro produto</Text>
              </Pressable>
            </View>

            <View style={styles.modalActions}>
              <Pressable style={styles.modalCancel} onPress={() => setShowReturnModal(false)}>
                <Text style={styles.modalCancelText}>Cancelar</Text>
              </Pressable>
              <Pressable style={styles.modalConfirm} onPress={handleConfirmReturn}>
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
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacing.stackSm,
    paddingTop: 40,
    paddingBottom: 12,
  },
  textTitle: {
    color: theme.colors.onBackground,
    fontSize: 22,
    fontWeight: '700',
    paddingHorizontal: 20,
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: theme.colors.background,
  },
  content: {
    paddingHorizontal: theme.spacing.marginMobile,
    paddingTop: theme.spacing.stackLg,
    paddingBottom: 110,
  },
  receiptCard: {
    backgroundColor: theme.colors.surfaceContainerLowest,
    borderRadius: theme.rounded.lg,
    padding: theme.spacing.stackLg,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
  },
  businessName: {
    ...theme.typography.headlineLg,
    color: theme.colors.primary,
    textAlign: 'center',
  },
  invoiceNumber: {
    ...theme.typography.headlineMd,
    color: theme.colors.onBackground,
    textAlign: 'center',
    marginTop: 2,
  },
  date: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
    textAlign: 'center',
    fontSize: 13,
    marginTop: 2,
  },
  badgeWrapper: {
    alignItems: 'center',
    marginTop: theme.spacing.stackMd,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: theme.spacing.stackMd,
    paddingVertical: 6,
    borderRadius: theme.rounded.full,
    gap: theme.spacing.stackSm,
  },
  badgeSuccess: {
    backgroundColor: '#1e7e34',
  },
  badgeWarning: {
    backgroundColor: theme.colors.tertiaryContainer,
  },
  badgeDanger: {
    backgroundColor: theme.colors.errorContainer,
  },
  statusBadgeText: {
    ...theme.typography.labelBold,
    color: theme.colors.onPrimary,
    fontSize: 12,
  },
  dashedDivider: {
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
    borderStyle: 'dashed',
    marginVertical: theme.spacing.stackLg,
  },
  itemsList: {
    gap: theme.spacing.stackMd,
  },
  itemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  itemInfo: {
    flex: 1,
    marginRight: theme.spacing.stackMd,
  },
  itemName: {
    ...theme.typography.labelBold,
    color: theme.colors.onBackground,
    fontSize: 15,
  },
  itemMeta: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
    fontSize: 13,
  },
  itemSubtotal: {
    ...theme.typography.labelBold,
    color: theme.colors.onBackground,
    fontSize: 15,
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  totalLabel: {
    ...theme.typography.headlineMd,
    color: theme.colors.onBackground,
  },
  totalValue: {
    ...theme.typography.displayCurrency,
    fontSize: 28,
    color: theme.colors.primary,
  },
  receiptFooter: {
    ...theme.typography.bodyMd,
    color: theme.colors.outline,
    textAlign: 'center',
    marginTop: theme.spacing.stackLg,
    fontSize: 13,
  },
  footerBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    backgroundColor: theme.colors.surfaceContainerLowest,
    paddingHorizontal: theme.spacing.marginMobile,
    paddingVertical: theme.spacing.stackMd,
    gap: theme.spacing.stackSm,
    borderTopWidth: 1,
    borderTopColor: theme.colors.outlineVariant,
  },
  homeBtn: {
    width: 56,
    height: 56,
    borderRadius: theme.rounded.md,
    backgroundColor: theme.colors.surfaceContainerLow,
    justifyContent: 'center',
    alignItems: 'center',
  },
  secondaryActionBtn: {
    flex: 1,
    height: 56,
    borderRadius: theme.rounded.md,
    backgroundColor: theme.colors.primaryContainer,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: theme.spacing.stackSm,
  },
  secondaryActionText: {
    ...theme.typography.mobileAction,
    color: theme.colors.onPrimaryContainer,
    fontSize: 15,
  },
  primaryActionBtn: {
    flex: 1.2,
    height: 56,
    borderRadius: theme.rounded.md,
    backgroundColor: theme.colors.primary,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: theme.spacing.stackSm,
  },
  primaryActionText: {
    ...theme.typography.mobileAction,
    color: theme.colors.onPrimary,
    fontSize: 15,
  },
  totalRowSecondary: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 6,
  },
  totalLabelSecondary: { color: theme.colors.onSurfaceVariant, fontSize: 13 },
  totalValueSecondary: { color: theme.colors.onSurface, fontSize: 14, fontWeight: '600' },
  pendingLabel: { color: theme.colors.error },
  pendingValue: { color: theme.colors.error, fontWeight: '700' },
  customerNameText: { color: theme.colors.onSurfaceVariant, fontSize: 13, marginTop: 2, textAlign: 'center' },
  modalLabel: {
    color: theme.colors.onSurfaceVariant,
    fontSize: 13,
    marginTop: 12,
    marginBottom: 6,
  },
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
  modalSubtitle: {
    color: theme.colors.onSurfaceVariant,
    fontSize: 13,
    marginBottom: 16,
  },
  modalInput: {
    backgroundColor: theme.colors.surfaceContainer,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 16,
    color: theme.colors.onSurface,
  },
  typeRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 8,
  },
  typeChip: {
    flex: 1,
    backgroundColor: theme.colors.surfaceContainerLow,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  typeChipActive: {
    backgroundColor: theme.colors.primary,
  },
  typeChipText: {
    color: theme.colors.onSurfaceVariant,
    fontSize: 13,
    fontWeight: '600',
  },
  typeChipTextActive: {
    color: theme.colors.onPrimary,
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

});