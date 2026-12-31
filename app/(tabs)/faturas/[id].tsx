import { AppAlertModal } from "@/src/components/AppAlertModal";
import { CenteredModal } from "@/src/components/CenteredModal";
import { theme } from "@/src/constants/theme";
import { db } from "@/src/db/client";
import { InvoiceRepository } from "@/src/repositories/invoice.repository";
import { getSettingValue } from "@/src/repositories/settings.repository";
import { leaveToCaller } from "@/src/utils/navigation";
import { openWhatsApp } from "@/src/utils/whatsapp";
import * as FileSystem from "expo-file-system/legacy";
import * as Print from "expo-print";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import * as Sharing from "expo-sharing";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle,
  Clock,
  FileDown,
  MessageCircle,
  Plus,
  XCircle,
} from "lucide-react-native";
import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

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
  status: string; // 'ativa' | 'cancelada'
  cancelReason?: string | null;
  items: InvoiceItem[];
  paymentStatus: "pago" | "caderneta" | "parcial";
  paidAmount: number;
  creditUsed?: number;
  cashGiven?: number;
  changeReturned?: number;
  changeKept?: number;
  customerName: string | null;
  customerPhone?: string | null;
};

export default function FaturaDetalhe() {
  const insets = useSafeAreaInsets();
  const { id, returnTo } = useLocalSearchParams<{
    id: string;
    returnTo?: string;
    fresh?: string;
  }>();
  const [invoice, setInvoice] = useState<InvoiceDetail | null>(null);
  const [businessName, setBusinessName] = useState("");
  const [generatingPdf, setGeneratingPdf] = useState(false);

  // Modais e ações de Anulação
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelling, setCancelling] = useState(false);
  const [alertCfg, setAlertCfg] = useState<{
    title: string;
    message: string;
    type: "success" | "danger";
    onOk?: () => void;
  } | null>(null);

  const fetchInvoiceData = useCallback(() => {
    if (id) {
      invoiceRepo.findWithItems(id).then(setInvoice);
      getSettingValue("business_name").then((v) => setBusinessName(v ?? ""));
    }
  }, [id]);

  useFocusEffect(fetchInvoiceData);

  // Manipulador seguro para retroceder respeitando o 'returnTo'
  const handleBack = useCallback(() => {
    if (returnTo) {
      leaveToCaller(returnTo);
    } else if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/(tabs)/faturas" as any);
    }
  }, [returnTo]);

  if (!invoice) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={theme.colors.primary} />
      </View>
    );
  }

  const isCancelled = invoice.status === "anulada";

  function getUnitSuffix(quantity: number): string {
    return quantity === 1 ? "unidade" : "unidades";
  }

  async function handleCancelInvoice() {
    if (!invoice || cancelling) return;
    setCancelling(true);
    try {
      await invoiceRepo.cancelInvoice(
        invoice.id,
        cancelReason.trim() || "Sem motivo especificado",
      );
      setShowCancelModal(false);
      setAlertCfg({
        type: "success",
        title: "Fatura anulada",
        message: "O stock de todos os produtos foi reposto com sucesso.",
        onOk: () => {
          if (returnTo) handleBack();
          else fetchInvoiceData();
        },
      });
    } catch {
      setAlertCfg({
        type: "danger",
        title: "Erro",
        message: "Não foi possível anular a fatura.",
      });
    } finally {
      setCancelling(false);
    }
  }

  async function handleWhatsApp() {
    if (!invoice) return;
    const money = (n: number) => `${n.toLocaleString("pt-AO")} Kz`;
    const date = new Date(invoice.createdAt).toLocaleDateString("pt-AO", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    });
    const lines = invoice.items.map(
      (i) => `${i.quantity}x ${i.productName} — ${money(i.subtotal)}`,
    );
    const missing = invoice.total - invoice.paidAmount;
    const text = [
      businessName ? `*${businessName}*` : null,
      `Fatura #${invoice.number} · ${date}`,
      "",
      ...lines,
      "",
      `*Total: ${money(invoice.total)}*`,
      invoice.status !== "anulada" && invoice.paymentStatus !== "pago"
        ? `Falta pagar: ${money(missing)}`
        : null,
      "",
      "Obrigado pela preferência! 🙏",
    ]
      .filter((l) => l !== null)
      .join("\n");
    const ok = await openWhatsApp(invoice.customerPhone, text);
    if (!ok) Alert.alert("WhatsApp", "Não foi possível abrir o WhatsApp.");
  }

  async function handleExportPDF() {
    if (!invoice) return;

    try {
      setGeneratingPdf(true);

      const itemsHtml = invoice.items
        .map(
          (i) => `
          <tr>
            <td style="padding: 8px 0; border-bottom: 1px dashed #eee;">${i.quantity}x ${i.productName}</td>
            <td style="padding: 8px 0; border-bottom: 1px dashed #eee; text-align: right;">${i.subtotal.toLocaleString("pt-AO")} Kz</td>
          </tr>
        `,
        )
        .join("");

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
                max-width: 380px;
                padding: 24px 20px;
                position: relative;
              }
              .header { text-align: center; margin-bottom: 20px; }
              .title { font-size: 20px; font-weight: bold; margin: 0; color: #a63b00; }
              .subtitle { font-size: 14px; color: #594138; margin-top: 4px; }
              .divider { border-top: 2px dashed #8d7166; margin: 15px 0; }
              table { width: 100%; border-collapse: collapse; margin-bottom: 15px; }
              .total-row { font-size: 18px; font-weight: bold; text-align: right; }
              .cancelled-watermark {
                border: 2px solid #ba1a1a;
                color: #ba1a1a;
                text-align: center;
                font-weight: bold;
                padding: 8px;
                margin-bottom: 15px;
                text-transform: uppercase;
                letter-spacing: 2px;
                border-radius: 4px;
              }
            </style>
          </head>
          <body>
            <div class="receipt-container">
              ${isCancelled ? '<div class="cancelled-watermark">FATURA ANULADA</div>' : ""}
              <div class="header">
                <div class="title">${businessName || "SmartZunga"}</div>
                <div class="subtitle">Comprovativo de Venda</div>
                <div class="subtitle">Fatura #${invoice.number}</div>
                <div class="subtitle">${new Date(
                  invoice.createdAt,
                ).toLocaleDateString("pt-AO", {
                  day: "2-digit",
                  month: "long",
                  year: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
                })}</div>
              </div>

              <div class="divider"></div>

              <table>
                <tbody>
                  ${itemsHtml}
                </tbody>
              </table>

              <div class="divider"></div>

              <div class="total-row" style="${isCancelled ? "text-decoration: line-through; color: #888;" : ""}">
                Valor: ${invoice.total.toLocaleString("pt-AO")} Kz
              </div>
              ${
                !isCancelled && invoice.paymentStatus !== "pago"
                  ? `
                <div style="font-size: 14px; color: #594138; text-align: right; margin-top: 4px;">
                  Pago: ${invoice.paidAmount.toLocaleString("pt-AO")} Kz
                </div>
                <div style="font-size: 14px; color: #ba1a1a; text-align: right; margin-top: 2px;">
                  Falta: ${(invoice.total - invoice.paidAmount).toLocaleString("pt-AO")} Kz
                </div>
              `
                  : ""
              }
            </div>
          </body>
        </html>
      `;

      // 1. Gera o PDF temporário
      const { uri: tempUri } = await Print.printToFileAsync({
        html: htmlContent,
      });

      // 2. Prepara o nome amigável do ficheiro
      const formattedNumber = String(invoice.number).padStart(5, "0");
      const sanitizedBusiness = (businessName || "SmartZunga")
        .replace(/[^a-zA-Z0-9]/g, "_")
        .replace(/_+/g, "_");
      const formattedDate = new Date(invoice.createdAt)
        .toISOString()
        .split("T")[0];

      const friendlyFileName = `Fatura_${formattedNumber}_${sanitizedBusiness}_${formattedDate}.pdf`;
      const targetUri = `${FileSystem.documentDirectory}${friendlyFileName}`;

      // 3. Move o ficheiro gerado para o nome final
      await FileSystem.moveAsync({
        from: tempUri,
        to: targetUri,
      });

      // 4. Compartilha/Exporta o ficheiro renomeado
      await Sharing.shareAsync(targetUri, {
        UTI: "com.adobe.pdf",
        mimeType: "application/pdf",
        dialogTitle: `Exportar ${friendlyFileName}`,
      });
    } catch {
      setAlertCfg({
        type: "danger",
        title: "Erro",
        message: "Não foi possível gerar o PDF da fatura.",
      });
    } finally {
      setGeneratingPdf(false);
    }
  }

  const renderPaymentBadge = () => {
    if (isCancelled) {
      return (
        <View style={[styles.statusBadge, styles.badgeError]}>
          <XCircle size={14} color={theme.colors.onError} />
          <Text
            style={[styles.statusBadgeText, { color: theme.colors.onError }]}
          >
            Fatura Anulada
          </Text>
        </View>
      );
    }

    switch (invoice.paymentStatus) {
      case "pago":
        return (
          <View style={[styles.statusBadge, styles.badgeSuccess]}>
            <CheckCircle size={14} color={theme.colors.onPrimary} />
            <Text style={styles.statusBadgeText}>Pago na totalidade</Text>
          </View>
        );
      case "caderneta":
        return (
          <View style={[styles.statusBadge, styles.badgeWarning]}>
            <Clock size={14} color={theme.colors.onTertiaryContainer} />
            <Text
              style={[
                styles.statusBadgeText,
                { color: theme.colors.onTertiaryContainer },
              ]}
            >
              Registado na Caderneta (A receber)
            </Text>
          </View>
        );
      case "parcial":
        const missing = invoice.total - invoice.paidAmount;
        return (
          <View style={[styles.statusBadge, styles.badgeDanger]}>
            <AlertTriangle size={14} color={theme.colors.onErrorContainer} />
            <Text
              style={[
                styles.statusBadgeText,
                { color: theme.colors.onErrorContainer },
              ]}
            >
              Parcial — Falta {missing.toLocaleString("pt-AO")} Kz
            </Text>
          </View>
        );
    }
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      {/* Cabeçalho de Navegação */}
      <View style={styles.header}>
        <Pressable
          style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]}
          onPress={handleBack}
          hitSlop={12}
        >
          <ArrowLeft size={22} color={theme.colors.onBackground} />
        </Pressable>
        <Text style={styles.textTitle}>Detalhes da Fatura</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View
          style={[
            styles.receiptCard,
            isCancelled && styles.receiptCardCancelled,
          ]}
        >
          {isCancelled && (
            <View style={styles.cancelledBanner}>
              <Text style={styles.cancelledBannerText}>ANULADA</Text>
              {invoice.cancelReason && (
                <Text style={styles.cancelledReasonText}>
                  Motivo: {invoice.cancelReason}
                </Text>
              )}
            </View>
          )}

          <Text style={styles.businessName}>
            {businessName || "SmartZunga"}
          </Text>
          <Text style={styles.invoiceNumber}>Fatura #{invoice.number}</Text>
          {invoice.customerName && (
            <Text style={styles.customerNameText}>
              Cliente: {invoice.customerName}
            </Text>
          )}
          <Text style={styles.date}>
            {new Date(invoice.createdAt).toLocaleDateString("pt-AO", {
              day: "2-digit",
              month: "long",
              year: "numeric",
              hour: "2-digit",
              minute: "2-digit",
            })}
          </Text>

          <View style={styles.badgeWrapper}>{renderPaymentBadge()}</View>

          <View style={styles.dashedDivider} />

          <View style={styles.itemsList}>
            {invoice.items.map((item) => (
              <View key={item.id} style={styles.itemRow}>
                <View style={styles.itemInfo}>
                  <Text style={styles.itemName}>{item.productName}</Text>
                  <Text style={styles.itemMeta}>
                    {item.quantity} x {item.unitPrice.toLocaleString("pt-AO")}{" "}
                    Kz
                  </Text>
                </View>
                <Text style={styles.itemSubtotal}>
                  {item.subtotal.toLocaleString("pt-AO")} Kz
                </Text>
              </View>
            ))}
          </View>

          <View style={styles.dashedDivider} />

          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>Valor da Fatura</Text>
            <Text
              style={[
                styles.totalValue,
                isCancelled && styles.strikethroughText,
              ]}
            >
              {invoice.total.toLocaleString("pt-AO")} Kz
            </Text>
          </View>

          {!isCancelled &&
            ((invoice.creditUsed ?? 0) > 0 || (invoice.cashGiven ?? 0) > 0) && (
              <>
                {(invoice.creditUsed ?? 0) > 0 && (
                  <View style={styles.totalRowSecondary}>
                    <Text style={styles.totalLabelSecondary}>
                      Crédito usado
                    </Text>
                    <Text style={styles.totalValueSecondary}>
                      −{invoice.creditUsed!.toLocaleString("pt-AO")} Kz
                    </Text>
                  </View>
                )}
                {(invoice.cashGiven ?? 0) > 0 && (
                  <View style={styles.totalRowSecondary}>
                    <Text style={styles.totalLabelSecondary}>
                      Valor entregue
                    </Text>
                    <Text style={styles.totalValueSecondary}>
                      {invoice.cashGiven!.toLocaleString("pt-AO")} Kz
                    </Text>
                  </View>
                )}
                {(invoice.changeReturned ?? 0) > 0 && (
                  <View style={styles.totalRowSecondary}>
                    <Text style={styles.totalLabelSecondary}>
                      Troco devolvido
                    </Text>
                    <Text style={styles.totalValueSecondary}>
                      {invoice.changeReturned!.toLocaleString("pt-AO")} Kz
                    </Text>
                  </View>
                )}
                {(invoice.changeKept ?? 0) > 0 && (
                  <View style={styles.totalRowSecondary}>
                    <Text style={styles.totalLabelSecondary}>
                      Troco guardado (crédito)
                    </Text>
                    <Text style={styles.totalValueSecondary}>
                      {invoice.changeKept!.toLocaleString("pt-AO")} Kz
                    </Text>
                  </View>
                )}
              </>
            )}

          {!isCancelled && invoice.paymentStatus !== "pago" && (
            <>
              <View style={styles.totalRowSecondary}>
                <Text style={styles.totalLabelSecondary}>Pago agora</Text>
                <Text style={styles.totalValueSecondary}>
                  {invoice.paidAmount.toLocaleString("pt-AO")} Kz
                </Text>
              </View>
              <View style={styles.totalRowSecondary}>
                <Text style={[styles.totalLabelSecondary, styles.pendingLabel]}>
                  Falta pagar
                </Text>
                <Text style={[styles.totalValueSecondary, styles.pendingValue]}>
                  {(invoice.total - invoice.paidAmount).toLocaleString("pt-AO")}{" "}
                  Kz
                </Text>
              </View>
            </>
          )}

          <Text style={styles.receiptFooter}>
            Obrigado pela preferência! 👋
          </Text>
        </View>
      </ScrollView>

      {/* Barra de Ações Inferior */}
      <View style={[styles.footerBar]}>
        <Pressable
          style={({ pressed }) => [
            styles.anotherSaleBtn,
            pressed && styles.pressed,
          ]}
          onPress={() => router.replace("/(tabs)/faturas/novo")}
        >
          <Plus color={theme.colors.onPrimary} size={20} />
          <Text style={styles.anotherSaleText}>Realizar outra venda</Text>
        </Pressable>

        <Pressable
          style={({ pressed }) => [styles.whatsBtn, pressed && styles.pressed]}
          onPress={handleWhatsApp}
        >
          <MessageCircle color="#fff" size={18} />
          <Text style={styles.whatsBtnText}>Enviar pelo WhatsApp</Text>
        </Pressable>

        <View style={styles.footerRow}>
          {!isCancelled ? (
            <Pressable
              style={({ pressed }) => [
                styles.secondaryActionBtn,
                pressed && styles.pressed,
              ]}
              onPress={() => setShowCancelModal(true)}
            >
              <XCircle color={theme.colors.error} size={18} />
              <Text style={styles.secondaryActionText}>Anular Fatura</Text>
            </Pressable>
          ) : (
            <View
              style={[
                styles.secondaryActionBtn,
                {
                  opacity: 0.5,
                  backgroundColor: theme.colors.surfaceContainerLow,
                },
              ]}
            >
              <XCircle color={theme.colors.outline} size={18} />
              <Text
                style={[
                  styles.secondaryActionText,
                  { color: theme.colors.outline },
                ]}
              >
                Fatura Anulada
              </Text>
            </View>
          )}

          <Pressable
            style={({ pressed }) => [
              styles.primaryActionBtn,
              generatingPdf && { opacity: 0.7 },
              pressed && !generatingPdf && styles.pressed,
            ]}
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
      </View>

      {/* Modal de Anulação */}
      <CenteredModal
        visible={showCancelModal}
        onClose={() => setShowCancelModal(false)}
      >
        <Text style={styles.modalTitle}>Anular Fatura #{invoice?.number}</Text>
        <Text style={styles.modalSubtitle}>
          Isto vai repor o stock destes produtos no teu inventário:
        </Text>

        <ScrollView style={{ maxHeight: 180 }}>
          {invoice?.items.map((item) => (
            <View key={item.id} style={styles.cancelItemRow}>
              <Text style={styles.cancelItemName}>{item.productName}</Text>
              <Text style={styles.cancelItemQty}>
                +{item.quantity} {getUnitSuffix(item.quantity)}
              </Text>
            </View>
          ))}
        </ScrollView>

        <Text style={styles.modalLabel}>Motivo da anulação (opcional)</Text>
        <TextInput
          style={styles.modalInput}
          placeholder="Ex: erro na contagem / cliente desistiu"
          placeholderTextColor={theme.colors.placeholder}
          value={cancelReason}
          onChangeText={setCancelReason}
        />

        <View style={styles.modalActions}>
          <Pressable
            style={({ pressed }) => [
              styles.modalCancel,
              pressed && styles.pressed,
            ]}
            onPress={() => setShowCancelModal(false)}
          >
            <Text style={styles.modalCancelText}>Voltar</Text>
          </Pressable>
          <Pressable
            style={({ pressed }) => [
              styles.modalConfirmDanger,
              cancelling && { opacity: 0.6 },
              pressed && !cancelling && styles.pressed,
            ]}
            onPress={handleCancelInvoice}
            disabled={cancelling}
          >
            <Text style={styles.modalConfirmText}>
              {cancelling ? "A anular..." : "Confirmar Anulação"}
            </Text>
          </Pressable>
        </View>
      </CenteredModal>
      <AppAlertModal
        visible={!!alertCfg}
        type={alertCfg?.type}
        title={alertCfg?.title ?? ""}
        message={alertCfg?.message ?? ""}
        onConfirm={() => {
          const ok = alertCfg?.onOk;
          setAlertCfg(null);
          ok?.();
        }}
        onCancel={() => setAlertCfg(null)}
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
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: theme.spacing.marginMobile,
    paddingVertical: theme.spacing.stackMd,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: theme.rounded.full,
    backgroundColor: theme.colors.surfaceContainerLow,
    justifyContent: "center",
    alignItems: "center",
  },
  textTitle: {
    ...theme.typography.headlineMd,
    color: theme.colors.onBackground,
  },
  centered: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: theme.colors.background,
  },
  content: {
    paddingHorizontal: theme.spacing.marginMobile,
    paddingTop: theme.spacing.stackMd,
    paddingBottom: 250,
  },
  receiptCard: {
    backgroundColor: theme.colors.surfaceContainerLowest,
    borderRadius: theme.rounded.lg,
    padding: theme.spacing.stackLg,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
    elevation: 3,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
  },
  receiptCardCancelled: {
    borderColor: theme.colors.error,
    backgroundColor: theme.colors.surfaceContainerLowest,
  },
  cancelledBanner: {
    backgroundColor: theme.colors.errorContainer,
    borderRadius: theme.rounded.sm,
    padding: 10,
    alignItems: "center",
    marginBottom: 16,
  },
  cancelledBannerText: {
    color: theme.colors.onErrorContainer,
    fontWeight: "800",
    fontSize: 16,
    letterSpacing: 1.5,
  },
  cancelledReasonText: {
    color: theme.colors.onErrorContainer,
    fontSize: 12,
    marginTop: 2,
  },
  businessName: {
    ...theme.typography.headlineLg,
    color: theme.colors.primary,
    textAlign: "center",
  },
  invoiceNumber: {
    ...theme.typography.headlineMd,
    color: theme.colors.onBackground,
    textAlign: "center",
    marginTop: 2,
  },
  date: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
    textAlign: "center",
    fontSize: 13,
    marginTop: 2,
  },
  customerNameText: {
    color: theme.colors.onSurfaceVariant,
    fontSize: 13,
    marginTop: 2,
    textAlign: "center",
  },
  badgeWrapper: {
    alignItems: "center",
    marginTop: theme.spacing.stackMd,
  },
  statusBadge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: theme.spacing.stackMd,
    paddingVertical: 6,
    borderRadius: theme.rounded.full,
    gap: theme.spacing.stackSm,
  },
  badgeSuccess: {
    backgroundColor: "#1e7e34",
  },
  badgeWarning: {
    backgroundColor: theme.colors.tertiaryContainer,
  },
  badgeDanger: {
    backgroundColor: theme.colors.errorContainer,
  },
  badgeError: {
    backgroundColor: theme.colors.error,
  },
  statusBadgeText: {
    ...theme.typography.labelBold,
    color: theme.colors.onPrimary,
    fontSize: 12,
  },
  dashedDivider: {
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
    borderStyle: "dashed",
    marginVertical: theme.spacing.stackLg,
  },
  itemsList: {
    gap: theme.spacing.stackMd,
  },
  itemRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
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
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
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
  strikethroughText: {
    textDecorationLine: "line-through",
    color: theme.colors.outline,
  },
  totalRowSecondary: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 6,
  },
  totalLabelSecondary: { color: theme.colors.onSurfaceVariant, fontSize: 13 },
  totalValueSecondary: {
    color: theme.colors.onSurface,
    fontSize: 14,
    fontWeight: "600",
  },
  pendingLabel: { color: theme.colors.error },
  pendingValue: { color: theme.colors.error, fontWeight: "700" },
  receiptFooter: {
    ...theme.typography.bodyMd,
    color: theme.colors.outline,
    textAlign: "center",
    marginTop: theme.spacing.stackLg,
    fontSize: 13,
  },
  footerBar: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: theme.colors.surfaceContainerLowest,
    paddingHorizontal: theme.spacing.marginMobile,
    paddingVertical: theme.spacing.stackMd,
    gap: theme.spacing.stackSm,
    borderTopWidth: 1,
    borderTopColor: theme.colors.outlineVariant,
    elevation: 8,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  secondaryActionBtn: {
    flex: 1,
    height: 40,
    borderRadius: theme.rounded.full,
    backgroundColor: theme.colors.errorContainer,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: theme.spacing.stackSm,
  },
  secondaryActionText: {
    ...theme.typography.mobileAction,
    color: theme.colors.onErrorContainer,
    fontSize: 14,
  },
  primaryActionBtn: {
    flex: 1.2,
    height: 40,
    borderRadius: theme.rounded.full,
    backgroundColor: theme.colors.primary,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: theme.spacing.stackSm,
  },
  primaryActionText: {
    ...theme.typography.mobileAction,
    color: theme.colors.onPrimary,
    fontSize: 14,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    alignItems: "center",
    justifyContent: "center",
  },
  modalBox: {
    backgroundColor: theme.colors.surfaceContainerLowest,
    borderRadius: theme.rounded.default,
    padding: theme.spacing.stackLg,
    width: "88%",
    maxHeight: "80%",
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
  },
  modalTitle: {
    color: theme.colors.onSurface,
    fontSize: 16,
    fontWeight: "700",
    marginBottom: 8,
  },
  modalSubtitle: {
    color: theme.colors.onSurfaceVariant,
    fontSize: 13,
    marginBottom: 16,
  },
  modalLabel: {
    color: theme.colors.onSurfaceVariant,
    fontSize: 13,
    marginTop: 12,
    marginBottom: 6,
  },
  modalInput: {
    backgroundColor: theme.colors.surfaceContainerLow,
    borderRadius: theme.rounded.default,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 15,
    color: theme.colors.onSurface,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
  },
  modalActions: {
    flexDirection: "row",
    gap: 10,
    marginTop: 16,
  },
  modalCancel: {
    flex: 1,
    backgroundColor: theme.colors.surfaceContainerLow,
    borderRadius: theme.rounded.default,
    paddingVertical: 12,
    alignItems: "center",
  },
  modalCancelText: {
    color: theme.colors.onSurfaceVariant,
    fontSize: 14,
    fontWeight: "600",
  },
  modalConfirmDanger: {
    flex: 1,
    backgroundColor: theme.colors.error,
    borderRadius: theme.rounded.default,
    paddingVertical: 12,
    alignItems: "center",
  },
  modalConfirmText: {
    color: theme.colors.onPrimary,
    fontSize: 14,
    fontWeight: "600",
  },
  cancelItemRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: theme.colors.outlineVariant,
  },
  cancelItemName: { color: theme.colors.onSurface, fontSize: 14 },
  cancelItemQty: {
    color: theme.colors.primary,
    fontSize: 14,
    fontWeight: "600",
  },
  pressed: {
    opacity: 0.75,
  },
  whatsBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    height: 40,
    borderRadius: theme.rounded.full,
    backgroundColor: "#25D366",
  },
  whatsBtnText: { color: "#fff", fontSize: 15, fontWeight: "800" },
  footerRow: {
    flexDirection: "row",
    gap: theme.spacing.stackSm,
  },
  anotherSaleBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    height: 40,
    borderRadius: theme.rounded.full,
    backgroundColor: theme.colors.primary,
  },
  anotherSaleText: {
    color: theme.colors.onPrimary,
    fontSize: 15,
    fontWeight: "800",
  },
});
