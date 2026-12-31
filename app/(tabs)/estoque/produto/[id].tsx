import { AlertConfig, AppAlertModal } from "@/src/components/AppAlertModal";
import { BatchSection } from "@/src/components/BatchSection";
import { CenteredModal } from "@/src/components/CenteredModal";
import { FamilyStockEntry } from "@/src/components/FamilyStockEntry";
import { ProductProductionSection } from "@/src/components/ProductProductionSection";
import {
  ExtraItem,
  extrasToMovement,
  extrasTotal,
  PurchaseExtras,
} from "@/src/components/PurchaseExtras";
import { Skeleton } from "@/src/components/Skeleton";
import { VariantTermProvider } from "@/src/components/VariantTermContext";
import {
  ENTRADA_REASONS,
  SAIDA_REASONS,
} from "@/src/constants/movement-reasons";
import { theme } from "@/src/constants/theme";
import { getPriceLabel, getUnitSuffix } from "@/src/constants/unit-labels";
import { getVariantTerm } from "@/src/constants/variant-terms";
import { db } from "@/src/db/client";
import { CustomerRepository } from "@/src/repositories/customer.repository";
import {
  InsufficientStockError,
  InventoryRepository,
} from "@/src/repositories/inventory.repository";
import { getAllCategories } from "@/src/repositories/product-category.repository";
import { ProductSupplierRepository } from "@/src/repositories/product-supplier.repository";
import { ProductRepository } from "@/src/repositories/product.repository";
import { getSettingValue } from "@/src/repositories/settings.repository";
import { movementLabel } from "@/src/utils/movement-label";
import { leaveToCaller } from "@/src/utils/navigation";
import { isValidAngolaPhone, isValidProductName } from "@/src/utils/validation";
import { openWhatsApp } from "@/src/utils/whatsapp";
import * as Print from "expo-print";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import * as Sharing from "expo-sharing";
import {
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  Calculator,
  Check,
  FileDown,
  MessageCircle,
  Minus,
  Package,
  Pencil,
  Phone,
  Plus,
  Trash2,
  UserPlus,
  X,
} from "lucide-react-native";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

/** "Hoje", "Ontem" ou "10 dez" — como nos extratos e nas conversas. */
function dayLabel(d: Date): string {
  const start = (x: Date) =>
    new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((start(new Date()) - start(d)) / 86400000);
  if (diff === 0) return "Hoje";
  if (diff === 1) return "Ontem";
  return d.toLocaleDateString("pt-AO", { day: "2-digit", month: "short" });
}

function groupByDay<T extends { createdAt: Date }>(
  items: T[],
): { key: string; label: string; items: T[] }[] {
  const out: { key: string; label: string; items: T[] }[] = [];
  for (const it of items) {
    const d = new Date(it.createdAt);
    const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
    const last = out[out.length - 1];
    if (last && last.key === key) last.items.push(it);
    else out.push({ key, label: dayLabel(d), items: [it] });
  }
  return out;
}

const productRepo = new ProductRepository(db);
const inventoryRepo = new InventoryRepository(db);
const customerRepo = new CustomerRepository(db);
const productSupplierRepo = new ProductSupplierRepository(db);

type Product = {
  id: string;
  name: string;
  unit: string;
  salePrice: number;
  trackStock: boolean;
  purchaseLabel: string | null;
  purchaseFactor: number;
  groupName?: string | null;
  kind: "venda" | "insumo" | "complemento";
  howMade: "revenda" | "faco_sei" | "faco_nao_sei";
  costPrice: number | null;
  photoUri?: string | null;
};

const FRACTIONABLE = ["kg", "litro"];
type Movement = {
  id: string;
  type: "entrada" | "saida" | "ajuste" | null;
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
  const { id, returnTo } = useLocalSearchParams<{
    id: string;
    returnTo: string;
  }>();
  const [product, setProduct] = useState<Product | null>(null);
  const [catName, setCatName] = useState<string | null>(null);
  const [movements, setMovements] = useState<Movement[]>([]);
  const [stock, setStock] = useState(0);
  const [produceSignal, setProduceSignal] = useState(0);
  const [modalType, setModalType] = useState<"entrada" | "saida" | null>(null);
  const [amount, setAmount] = useState("");
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [allSuppliers, setAllSuppliers] = useState<Supplier[]>([]);
  const [showSupplierPicker, setShowSupplierPicker] = useState(false);

  const [reasonCategory, setReasonCategory] = useState<string>("");

  const [unitCost, setUnitCost] = useState("");
  const [showNewSupplierForm, setShowNewSupplierForm] = useState(false);
  const [newSupplierName, setNewSupplierName] = useState("");
  const [newSupplierPhone, setNewSupplierPhone] = useState("");
  const [creatingSupplier, setCreatingSupplier] = useState(false);

  const [totalQuantityReceived, setTotalQuantityReceived] = useState("");
  const [totalPaid, setTotalPaid] = useState("");
  const [extras, setExtras] = useState<ExtraItem[]>([]);
  const [purchaseSupplierId, setPurchaseSupplierId] = useState<string | null>(
    null,
  );
  const [showHelper, setShowHelper] = useState(false);
  const [helperPackages, setHelperPackages] = useState("");
  const [helperUnitsEach, setHelperUnitsEach] = useState("");
  const [lastPurchase, setLastPurchase] = useState<LastPurchase | null>(null);
  const [showPurchaseReceiptPrompt, setShowPurchaseReceiptPrompt] =
    useState(false);
  const [generatingReceipt, setGeneratingReceipt] = useState(false);

  const [alertConfig, setAlertConfig] = useState<AlertConfig>({
    visible: false,
    title: "",
    message: "",
  });

  const showAlert = (
    title: string,
    message: string,
    type: "success" | "warning" | "danger" | "info" = "info",
    confirmText = "OK",
    onConfirm?: () => void,
    showCancel = false,
    onCancel?: () => void,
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

  const reasons = modalType === "entrada" ? ENTRADA_REASONS : SAIDA_REASONS;

  // Validações estritas para o fornecedor:
  const supplierNameError =
    newSupplierName.trim().length > 0 && !isValidProductName(newSupplierName);

  // Telefone deve ter exatamente 9 dígitos e começar por 9 (usando a tua função de validação ou regra rigorosa)
  const cleanPhone = newSupplierPhone.replace(/\D/g, "");
  const phoneError =
    cleanPhone.length > 0 &&
    (!isValidAngolaPhone(cleanPhone) ||
      cleanPhone.length !== 9 ||
      !cleanPhone.startsWith("9"));

  const isFractional = FRACTIONABLE.includes(product?.unit ?? "");
  const cleanQty = (t: string) =>
    isFractional
      ? t.replace(/[^0-9.,]/g, "").replace(",", ".")
      : t.replace(/[^0-9]/g, "");

  const calculatedUnitCost =
    Number(totalQuantityReceived) > 0 && Number(totalPaid) > 0
      ? Number(totalPaid) / Number(totalQuantityReceived)
      : 0;
  const extrasSum = extrasTotal(extras);
  // Custo real por unidade: mercadoria + transporte e outros gastos da compra.
  const effectiveUnitCost =
    calculatedUnitCost > 0 && Number(totalQuantityReceived) > 0
      ? calculatedUnitCost + extrasSum / Number(totalQuantityReceived)
      : 0;

  useFocusEffect(
    useCallback(() => {
      load();
    }, [id]),
  );

  useEffect(() => {
    setReasonCategory("");
    setUnitCost("");
  }, [modalType]);

  useEffect(() => {
    if (!showSupplierPicker) {
      setShowNewSupplierForm(false);
      setNewSupplierName("");
      setNewSupplierPhone("");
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
    getAllCategories()
      .then((cs: any[]) =>
        setCatName(cs.find((c) => c.id === p?.categoryId)?.name ?? null),
      )
      .catch(() => {});
    setMovements(movs.reverse());
    setStock(currentStock);
    setSuppliers(linkedSuppliers);
  }

  async function openSupplierPicker() {
    const all = await customerRepo.findAll();
    const fornecedores = all.filter((c) => c.type === "fornecedor");
    setAllSuppliers(
      fornecedores.filter((f) => !suppliers.some((s) => s.id === f.id)),
    );
    setShowSupplierPicker(true);
  }

  async function handleCreateAndLinkSupplier() {
    if (
      !newSupplierName.trim() ||
      supplierNameError ||
      creatingSupplier ||
      phoneError
    )
      return;
    setCreatingSupplier(true);

    try {
      const supplierId = await customerRepo.create({
        type: "fornecedor",
        name: newSupplierName.trim(),
        phone: cleanPhone,
      });

      await productSupplierRepo.link(id, supplierId);

      setNewSupplierName("");
      setNewSupplierPhone("");
      setShowNewSupplierForm(false);
      setShowSupplierPicker(false);
      load();
    } catch {
      showAlert("Erro", "Não foi possível criar o fornecedor.", "danger");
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

    if (modalType === "entrada" && reasonCategory === "compra") {
      quantity = Number(totalQuantityReceived);
      unitCostValue = calculatedUnitCost;
    } else {
      quantity = Number(amount);
      unitCostValue =
        modalType === "entrada" && reasonCategory === "compra"
          ? Number(unitCost) || undefined
          : undefined;
    }

    if (!(quantity > 0)) return;

    try {
      await inventoryRepo.addMovement({
        productId: id,
        type: modalType,
        quantity,
        reasonCategory,
        reason: reasons.find((r) => r.key === reasonCategory)?.label,
        unitCost: unitCostValue,
        supplierId:
          modalType === "entrada" && reasonCategory === "compra"
            ? (purchaseSupplierId ?? suppliers[0]?.id)
            : undefined,
        extras:
          modalType === "entrada" && reasonCategory === "compra"
            ? extrasToMovement(extras)
            : undefined,
      });
    } catch (e) {
      if (e instanceof InsufficientStockError) {
        showAlert(
          "Stock insuficiente",
          `Só tens ${e.available} ${getUnitSuffix(product!.unit, e.available)}. Não é possível retirar ${e.requested}.`,
          "warning",
        );
      } else {
        showAlert(
          "Erro",
          e instanceof Error
            ? e.message
            : "Não foi possível registar o movimento.",
          "danger",
        );
      }
      return;
    }

    const totalPaidAmount = unitCostValue ? unitCostValue * quantity : 0;

    if (
      modalType === "entrada" &&
      reasonCategory === "compra" &&
      totalPaidAmount > 0
    ) {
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

    setAmount("");
    setReasonCategory("");
    setUnitCost("");
    setTotalQuantityReceived("");
    setTotalPaid("");
    setExtras([]);
    setHelperPackages("");
    setHelperUnitsEach("");
    setShowHelper(false);
    setModalType(null);

    load();
  }

  function handleDelete() {
    showAlert(
      "Eliminar produto",
      `Tens a certeza que queres eliminar "${product!.name}"? O histórico de faturas já emitidas não é afetado, mas o produto deixa de aparecer no stock.`,
      "danger",
      "Eliminar",
      async () => {
        try {
          await productRepo.softDelete(id);
          router.dismissTo("/(tabs)/estoque");
        } catch {
          showAlert("Erro", "Não foi possível eliminar o produto.", "danger");
        }
      },
      true,
    );
  }

  async function handleReceiptWhatsApp() {
    if (!lastPurchase) return;
    const businessName =
      (await getSettingValue("business_name")) ?? "SmartZunga";
    const text = [
      `*Comprovativo de compra* · ${businessName}`,
      lastPurchase.date.toLocaleDateString("pt-AO", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      }),
      "",
      `${lastPurchase.quantity} ${lastPurchase.unit} de ${lastPurchase.productName}`,
      `Preço unitário: ${lastPurchase.unitCost.toLocaleString("pt-AO")} Kz`,
      `*Total pago: ${lastPurchase.total.toLocaleString("pt-AO")} Kz*`,
    ].join("\n");
    const ok = await openWhatsApp(selectedSupplierForReceipt?.phone, text);
    if (!ok)
      showAlert("WhatsApp", "Não foi possível abrir o WhatsApp.", "danger");
  }

  async function handleExportReceiptPDF() {
    if (!lastPurchase) return;
    setGeneratingReceipt(true);
    try {
      const businessName =
        (await getSettingValue("business_name")) ?? "SmartZunga";
      const supplierName = selectedSupplierForReceipt?.name ?? "Fornecedor";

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
            <div class="subtitle">${lastPurchase.date.toLocaleDateString(
              "pt-AO",
              {
                day: "2-digit",
                month: "long",
                year: "numeric",
                hour: "2-digit",
                minute: "2-digit",
              },
            )}</div>
          </div>
          <div class="divider"></div>
          <div class="row"><span>Fornecedor</span><span>${supplierName}</span></div>
          <div class="row"><span>Produto</span><span>${lastPurchase.productName}</span></div>
          <div class="row"><span>Quantidade</span><span>${lastPurchase.quantity} ${lastPurchase.unit}</span></div>
          <div class="row"><span>Preço unitário</span><span>${lastPurchase.unitCost.toLocaleString(
            "pt-AO",
          )} Kz</span></div>
          <div class="divider"></div>
          <div class="total-row">Total pago: ${lastPurchase.total.toLocaleString(
            "pt-AO",
          )} Kz</div>
          <div class="footer"><p>Documento gerado via SmartZunga</p></div>
        </body>
      </html>
    `;
      const { uri } = await Print.printToFileAsync({ html });
      await Sharing.shareAsync(uri, {
        UTI: ".pdf",
        mimeType: "application/pdf",
      });
    } catch {
      showAlert("Erro", "Não foi possível gerar o PDF.", "danger");
    } finally {
      setGeneratingReceipt(false);
    }
  }

  const isFormInvalid =
    !reasonCategory ||
    (modalType === "entrada" && reasonCategory === "compra"
      ? !totalQuantityReceived ||
        !totalPaid ||
        Number(totalQuantityReceived) <= 0 ||
        Number(totalPaid) <= 0
      : !amount || Number(amount) <= 0) ||
    (modalType === "saida" && !!product?.trackStock && Number(amount) > stock);

  if (!product) {
    return (
      <View style={styles.container}>
        <View style={styles.header}>
          <Skeleton width={40} height={40} borderRadius={20} />
          <Skeleton width={150} height={18} borderRadius={4} />
          <View style={{ width: 40 }} />
        </View>
        <View style={styles.content}>
          <Skeleton
            width="100%"
            height={100}
            borderRadius={16}
            style={{ marginBottom: 16 }}
          />
          <Skeleton
            width="100%"
            height={56}
            borderRadius={12}
            style={{ marginBottom: 20 }}
          />
          <Skeleton
            width={100}
            height={14}
            borderRadius={4}
            style={{ marginBottom: 10 }}
          />
          <Skeleton width="100%" height={44} borderRadius={12} />
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Pressable
          style={styles.backBtn}
          onPress={() => leaveToCaller(returnTo)}
          hitSlop={12}
        >
          <ArrowLeft size={22} color={theme.colors.onBackground} />
        </Pressable>
        <Text style={styles.headerTitle} numberOfLines={1}>
          {product.name}
        </Text>
        <View style={{ flexDirection: "row" }}>
          <Pressable
            style={({ pressed }) => [
              styles.iconBtn,
              styles.deleteBtn,
              pressed && styles.btnPressed,
            ]}
            onPress={handleDelete}
            hitSlop={12}
          >
            <Trash2 size={20} color={theme.colors.error} />
          </Pressable>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        {/* Cabeçalho tipo perfil: foto, nome e números principais */}
        <View style={styles.profileCard}>
          {product.photoUri ? (
            <Image
              source={{ uri: product.photoUri }}
              style={styles.profilePhoto}
            />
          ) : (
            <View style={[styles.profilePhoto, styles.profilePhotoEmpty]}>
              <Package size={36} color={theme.colors.outline} />
            </View>
          )}
          <Text style={styles.profileName} numberOfLines={2}>
            {product.groupName
              ? `${product.groupName} ${product.name}`
              : product.name}
          </Text>
          <View style={styles.statsRow}>
            <View style={styles.stat}>
              <Text style={styles.statValue}>
                {product.trackStock ? stock : "Levas"}
              </Text>
              <Text style={styles.statLabel}>
                {product.trackStock
                  ? `Em stock · ${getUnitSuffix(product.unit, stock)}`
                  : "Sem contagem"}
              </Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.stat}>
              <Text style={styles.statValue}>
                {product.kind === "insumo"
                  ? product.costPrice
                    ? `${Math.round(product.costPrice * 100) / 100} Kz`
                    : "—"
                  : product.salePrice > 0
                    ? `${product.salePrice.toLocaleString("pt-AO")} Kz`
                    : "Grátis"}
              </Text>
              <Text style={styles.statLabel}>
                {product.kind === "insumo"
                  ? "Custo médio"
                  : getPriceLabel(product.unit)}
              </Text>
            </View>
            {product.kind !== "insumo" && (
              <>
                <View style={styles.statDivider} />
                <View style={styles.stat}>
                  <Text style={styles.statValue}>
                    {product.costPrice &&
                    product.costPrice > 0 &&
                    product.salePrice > 0
                      ? `${Math.round((product.salePrice - product.costPrice) * 100) / 100} Kz`
                      : "—"}
                  </Text>
                  <Text style={styles.statLabel}>Lucro por un.</Text>
                </View>
              </>
            )}
          </View>
        </View>

        {/* Sem contagem: vende-se por levas */}
        {!product.trackStock && (
          <BatchSection productId={id} onChanged={load} />
        )}

        {/* Botões de Ação Rápida: mudam conforme o tipo de produto */}
        <View style={styles.actionRow}>
          {product.trackStock && (
            <>
              {product.kind === "venda" && product.howMade === "faco_sei" ? (
                <Pressable
                  style={[styles.actionBtn, styles.actionEntrada]}
                  onPress={() => setProduceSignal((n) => n + 1)}
                >
                  <Plus color={theme.colors.onPrimary} size={18} />
                  <Text style={styles.actionTextEntrada}>Fiz mais</Text>
                </Pressable>
              ) : (
                <Pressable
                  style={[styles.actionBtn, styles.actionEntrada]}
                  onPress={() => {
                    setModalType("entrada");
                    setReasonCategory("compra");
                  }}
                >
                  <Plus color={theme.colors.onPrimary} size={18} />
                  <Text style={styles.actionTextEntrada}>
                    {product.kind === "insumo" ? "Comprei" : "Comprei mais"}
                  </Text>
                </Pressable>
              )}

              <Pressable
                style={[styles.actionBtn, styles.actionSaida]}
                onPress={() => {
                  setModalType("saida");
                  setReasonCategory("");
                }}
              >
                <Minus color={theme.colors.onPrimaryContainer} size={18} />
                <Text style={styles.actionTextSaida}>
                  {product.kind === "insumo"
                    ? "Usei / estragou"
                    : "Tirar / estragou"}
                </Text>
              </Pressable>
            </>
          )}
          <Pressable
            style={[
              styles.actionBtn,
              styles.actionEdit,
              !product.trackStock && { flex: 1 },
            ]}
            onPress={() =>
              router.push(`/(tabs)/estoque/produto/editar?id=${id}`)
            }
          >
            <Pencil color={theme.colors.primary} size={18} />
            <Text style={styles.actionTextEdit}>Editar</Text>
          </Pressable>
        </View>

        {/* Secção de Fornecedores Vinculados */}
        {(product.kind === "insumo" ||
          (product.kind === "venda" && product.howMade === "revenda")) && (
          <View style={styles.sectionCard}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Fornecedores</Text>
              <Pressable
                style={styles.addSupplierBtn}
                onPress={openSupplierPicker}
              >
                <UserPlus color={theme.colors.primary} size={18} />
                <Text style={styles.addSupplierText}>Vincular</Text>
              </Pressable>
            </View>

            {suppliers.length === 0 ? (
              <Text style={styles.emptyText}>
                Nenhum fornecedor vinculado a este produto.
              </Text>
            ) : (
              suppliers.map((s) => (
                <View key={s.id} style={styles.supplierRow}>
                  <View style={styles.supplierInfo}>
                    <Text style={styles.supplierName}>{s.name}</Text>
                    {s.phone && (
                      <View style={styles.phoneRow}>
                        <Phone
                          size={12}
                          color={theme.colors.onSurfaceVariant}
                        />
                        <Text style={styles.supplierPhone}>{s.phone}</Text>
                      </View>
                    )}
                  </View>

                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 8,
                    }}
                  >
                    {!!s.phone && (
                      <>
                        <Pressable
                          style={styles.roundBtn}
                          onPress={() => Linking.openURL(`tel:${s.phone}`)}
                          hitSlop={6}
                        >
                          <Phone size={16} color={theme.colors.primary} />
                        </Pressable>
                        <Pressable
                          style={[
                            styles.roundBtn,
                            { backgroundColor: "#25D366" },
                          ]}
                          onPress={() =>
                            openWhatsApp(
                              s.phone,
                              `Olá ${s.name}, preciso de ${product.name}. Tens disponível?`,
                            )
                          }
                          hitSlop={6}
                        >
                          <MessageCircle size={16} color="#fff" />
                        </Pressable>
                      </>
                    )}
                    <Pressable
                      style={styles.unlinkBtn}
                      onPress={() => handleUnlinkSupplier(s.id)}
                      hitSlop={8}
                    >
                      <X color={theme.colors.error} size={18} />
                    </Pressable>
                  </View>
                </View>
              ))
            )}
          </View>
        )}

        {product.groupName && product.howMade === "revenda" ? (
          <VariantTermProvider categoryName={catName}>
            <FamilyStockEntry
              groupName={product.groupName}
              purchaseLabel={product.purchaseLabel}
              purchaseFactor={product.purchaseFactor}
              onChanged={load}
            />
          </VariantTermProvider>
        ) : null}

        {product.groupName ? (
          <Pressable
            style={styles.manageFamily}
            onPress={() =>
              router.push({
                pathname: "/(tabs)/estoque/familia",
                params: { groupName: product.groupName! },
              })
            }
          >
            <Text style={styles.manageFamilyText}>
              Gerir {getVariantTerm(catName).many} de {product.groupName}
            </Text>
          </Pressable>
        ) : null}

        <ProductProductionSection
          productId={id}
          onChanged={load}
          produceSignal={produceSignal}
        />

        {/* Histórico de Movimentações */}
        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>Histórico de Movimentos</Text>

          {movements.length === 0 ? (
            <Text style={styles.emptyText}>
              Ainda não existem movimentos registados.
            </Text>
          ) : (
            groupByDay(movements).map((g) => (
              <View key={g.key}>
                <Text style={styles.dayLabel}>{g.label}</Text>
                {g.items.map((item) => (
                  <View key={item.id} style={styles.movRow}>
                    <View style={styles.movLeft}>
                      <View
                        style={[
                          styles.movIconCircle,
                          item.type === "saida"
                            ? styles.movIconSaida
                            : styles.movIconEntrada,
                        ]}
                      >
                        {item.type === "saida" ? (
                          <ArrowUpRight size={18} color={theme.colors.error} />
                        ) : (
                          <ArrowDownLeft size={18} color="#2e7d32" />
                        )}
                      </View>
                      <View>
                        <Text style={styles.movReason}>
                          {movementLabel(item).title}
                        </Text>
                        {!!movementLabel(item).detail && (
                          <Text style={styles.movDate}>
                            Motivo: {movementLabel(item).detail}
                          </Text>
                        )}
                        <Text style={styles.movDate}>
                          {new Date(item.createdAt).toLocaleTimeString(
                            "pt-AO",
                            {
                              hour: "2-digit",
                              minute: "2-digit",
                            },
                          )}
                        </Text>
                      </View>
                    </View>

                    <Text
                      style={[
                        styles.movQty,
                        item.type === "saida"
                          ? styles.movQtyOut
                          : styles.movQtyIn,
                      ]}
                    >
                      {item.type === "saida" ? "-" : "+"}
                      {item.quantity}
                    </Text>
                  </View>
                ))}
              </View>
            ))
          )}
        </View>
      </ScrollView>

      {/* Modal de Entrada / Saída */}
      <CenteredModal
        visible={modalType !== null}
        onClose={() => setModalType(null)}
      >
        <ScrollView
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View>
            <Text style={styles.modalTitle}>
              {modalType === "entrada"
                ? "Registar Entrada no Stock"
                : "Registar Saída do Stock"}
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
                    setAmount("");
                    setTotalQuantityReceived("");
                    setTotalPaid("");
                    // Compra por outra unidade (ex: cartão de 24): já preenche a ajuda
                    if (r.key === "compra" && product.purchaseFactor > 1) {
                      setShowHelper(true);
                      setHelperPackages("");
                      setHelperUnitsEach(String(product.purchaseFactor));
                    }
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

            {modalType === "entrada" && reasonCategory === "compra" && (
              <>
                {suppliers.length > 0 && (
                  <>
                    <Text style={styles.modalLabel}>Comprei a</Text>
                    <View style={styles.reasonRow}>
                      {suppliers.map((sp) => {
                        const active =
                          (purchaseSupplierId ?? suppliers[0]?.id) === sp.id;
                        return (
                          <Pressable
                            key={sp.id}
                            style={[
                              styles.reasonChip,
                              active && styles.reasonChipActive,
                            ]}
                            onPress={() => setPurchaseSupplierId(sp.id)}
                          >
                            <Text
                              style={[
                                styles.reasonChipText,
                                active && styles.reasonChipTextActive,
                              ]}
                            >
                              {sp.name}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </>
                )}
                <Text style={styles.modalLabel}>
                  Quantas {getUnitSuffix(product.unit, 2)} compraste no total?
                </Text>

                {!showHelper ? (
                  <>
                    <TextInput
                      style={styles.modalInput}
                      keyboardType={isFractional ? "decimal-pad" : "number-pad"}
                      placeholder="Ex: 72"
                      placeholderTextColor={theme.colors.placeholder}
                      value={totalQuantityReceived}
                      onChangeText={(t) =>
                        setTotalQuantityReceived(cleanQty(t))
                      }
                    />
                    <Pressable
                      style={styles.helperToggle}
                      onPress={() => setShowHelper(true)}
                    >
                      <Calculator size={16} color={theme.colors.primary} />
                      <Text style={styles.helperToggleText}>
                        Não sei de cabeça, ajuda-me a somar
                      </Text>
                    </Pressable>
                  </>
                ) : (
                  <View style={styles.helperBox}>
                    <Text style={styles.helperHint}>
                      {product.purchaseLabel
                        ? `Quantos ${product.purchaseLabel} compraste? Cada ${product.purchaseLabel} tem ${product.purchaseFactor} ${getUnitSuffix(product.unit, 2)}`
                        : "Ex: comprei 6 caixas, cada caixa tem 12 pacotes"}
                    </Text>

                    <View style={styles.helperRow}>
                      <TextInput
                        style={[styles.modalInput, styles.helperInput]}
                        keyboardType="number-pad"
                        placeholder={
                          product.purchaseLabel
                            ? `Nº de ${product.purchaseLabel}`
                            : "Nº de embalagens"
                        }
                        placeholderTextColor={theme.colors.placeholder}
                        value={helperPackages}
                        onChangeText={(t) => setHelperPackages(cleanQty(t))}
                        autoFocus
                      />
                      <Text style={styles.helperTimes}>×</Text>
                      <TextInput
                        style={[styles.modalInput, styles.helperInput]}
                        keyboardType="number-pad"
                        placeholder={`${getUnitSuffix(product.unit, 2)} cada`}
                        placeholderTextColor={theme.colors.placeholder}
                        value={helperUnitsEach}
                        onChangeText={(t) => setHelperUnitsEach(cleanQty(t))}
                      />
                    </View>

                    {Number(helperPackages) > 0 &&
                    Number(helperUnitsEach) > 0 ? (
                      <View style={styles.helperResultRow}>
                        <Text style={styles.helperResult}>
                          = {Number(helperPackages) * Number(helperUnitsEach)}{" "}
                          {getUnitSuffix(product.unit, 2)}
                        </Text>
                        <Pressable
                          style={styles.helperConfirmBtn}
                          onPress={() => {
                            setTotalQuantityReceived(
                              String(
                                Number(helperPackages) *
                                  Number(helperUnitsEach),
                              ),
                            );
                            setShowHelper(false);
                          }}
                        >
                          <Check size={14} color={theme.colors.onPrimary} />
                          <Text style={styles.helperConfirmText}>
                            Usar este valor
                          </Text>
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

                <Text style={styles.modalLabel}>
                  Quanto pagaste no total? (Kz)
                </Text>
                <TextInput
                  style={styles.modalInput}
                  keyboardType="number-pad"
                  placeholder="Ex: 15000"
                  placeholderTextColor={theme.colors.placeholder}
                  value={totalPaid}
                  onChangeText={(t) => setTotalPaid(t.replace(/[^0-9]/g, ""))}
                />

                <PurchaseExtras value={extras} onChange={setExtras} />

                {calculatedUnitCost > 0 && (
                  <View style={styles.resultHighlight}>
                    {extrasSum > 0 && (
                      <>
                        <View style={styles.comparisonRow}>
                          <Text style={styles.comparisonLabel}>
                            Mercadoria un.:
                          </Text>
                          <Text style={styles.comparisonValue}>
                            {Math.round(calculatedUnitCost * 100) / 100} Kz
                          </Text>
                        </View>
                        <View style={styles.comparisonRow}>
                          <Text style={styles.comparisonLabel}>
                            Gastos da compra un.:
                          </Text>
                          <Text style={styles.comparisonValue}>
                            +
                            {Math.round(
                              (extrasSum / Number(totalQuantityReceived)) * 100,
                            ) / 100}{" "}
                            Kz
                          </Text>
                        </View>
                      </>
                    )}
                    <View style={styles.comparisonRow}>
                      <Text style={styles.comparisonLabel}>Custo un.:</Text>
                      <Text style={styles.comparisonValue}>
                        {(
                          Math.round(effectiveUnitCost * 100) / 100
                        ).toLocaleString("pt-AO")}{" "}
                        Kz
                      </Text>
                    </View>

                    {product.kind !== "insumo" && (
                      <>
                        <View style={styles.comparisonRow}>
                          <Text style={styles.comparisonLabel}>
                            Preço de venda:
                          </Text>
                          <Text style={styles.comparisonValue}>
                            {product.salePrice.toLocaleString("pt-AO")} Kz
                          </Text>
                        </View>

                        <View style={styles.divider} />

                        <View style={styles.comparisonRow}>
                          <Text style={styles.profitLabel}>
                            Ganho por {getUnitSuffix(product.unit, 1)}:
                          </Text>
                          <Text
                            style={[
                              styles.profitValue,
                              product.salePrice - effectiveUnitCost < 0 &&
                                styles.negativeProfit,
                            ]}
                          >
                            {product.salePrice - effectiveUnitCost >= 0
                              ? "+"
                              : ""}
                            {(
                              Math.round(
                                (product.salePrice - effectiveUnitCost) * 100,
                              ) / 100
                            ).toLocaleString("pt-AO")}{" "}
                            Kz
                          </Text>
                        </View>
                      </>
                    )}
                  </View>
                )}
              </>
            )}

            {modalType !== "entrada" || reasonCategory !== "compra" ? (
              <>
                <Text style={styles.modalLabel}>Quantidade</Text>
                <View style={styles.inputWithMic}>
                  <TextInput
                    style={[styles.modalInput, styles.inputFlex]}
                    keyboardType={isFractional ? "decimal-pad" : "number-pad"}
                    placeholder="0"
                    placeholderTextColor={theme.colors.placeholder}
                    value={amount}
                    onChangeText={(t) => setAmount(cleanQty(t))}
                  />
                </View>
              </>
            ) : null}

            <View style={styles.modalActions}>
              <Pressable
                style={styles.modalCancel}
                onPress={() => setModalType(null)}
              >
                <Text style={styles.modalCancelText}>Cancelar</Text>
              </Pressable>
              <Pressable
                style={[
                  styles.modalConfirm,
                  isFormInvalid && styles.modalConfirmDisabled,
                ]}
                onPress={confirmMovement}
                disabled={isFormInvalid}
              >
                <Text style={styles.modalConfirmText}>Confirmar</Text>
              </Pressable>
            </View>
          </View>
        </ScrollView>
      </CenteredModal>

      {/* Modal de Seleção de Fornecedor */}
      <CenteredModal
        visible={showSupplierPicker}
        onClose={() => setShowSupplierPicker(false)}
      >
        <ScrollView
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View>
            <View style={styles.pickerHeader}>
              <Text style={styles.pickerTitle}>Vincular Fornecedor</Text>
              <Pressable
                onPress={() => setShowSupplierPicker(false)}
                hitSlop={12}
              >
                <X size={20} color={theme.colors.onSurfaceVariant} />
              </Pressable>
            </View>

            {!showNewSupplierForm ? (
              <>
                {allSuppliers.length === 0 ? (
                  <View style={styles.pickerEmpty}>
                    <Text style={styles.emptyText}>
                      Ainda não tens fornecedores cadastrados.
                    </Text>
                  </View>
                ) : (
                  <View>
                    {allSuppliers.map((item) => (
                      <Pressable
                        key={item.id}
                        style={styles.pickerRow}
                        onPress={() => handleLinkSupplier(item)}
                      >
                        <Text style={styles.pickerRowText}>{item.name}</Text>
                        {item.phone && (
                          <Text style={styles.pickerPhoneText}>
                            {item.phone}
                          </Text>
                        )}
                      </Pressable>
                    ))}
                  </View>
                )}

                <Pressable
                  style={styles.newSupplierBtn}
                  onPress={() => setShowNewSupplierForm(true)}
                >
                  <Plus size={18} color={theme.colors.primary} />
                  <Text style={styles.newSupplierBtnText}>
                    Cadastrar novo fornecedor
                  </Text>
                </Pressable>
              </>
            ) : (
              <View style={styles.newSupplierForm}>
                <Text style={styles.modalLabel}>Nome do fornecedor</Text>
                <TextInput
                  style={[
                    styles.modalInput,
                    supplierNameError && styles.inputError,
                  ]}
                  placeholder="Ex: João, Mercado do Kikolo"
                  placeholderTextColor={theme.colors.placeholder}
                  value={newSupplierName}
                  onChangeText={(t) => {
                    // Garante que o nome começa por letras
                    const clean = t.replace(/^[^a-zA-ZÀ-ÿ]+/, "");
                    setNewSupplierName(clean);
                  }}
                  autoFocus
                />
                {supplierNameError && (
                  <Text style={{ color: theme.colors.error, fontSize: 12 }}>
                    O nome deve começar com letras e não pode conter apenas
                    números.
                  </Text>
                )}

                <Text style={styles.modalLabel}>Telefone</Text>
                <TextInput
                  style={[styles.modalInput, phoneError && styles.inputError]}
                  placeholder="9XX XXX XXX"
                  placeholderTextColor={theme.colors.placeholder}
                  keyboardType="number-pad"
                  maxLength={9}
                  value={newSupplierPhone}
                  onChangeText={(t) => {
                    // Apenas números, máximo 9 dígitos começando por 9
                    const numeric = t.replace(/[^0-9]/g, "");
                    if (numeric.length === 0 || numeric.startsWith("9")) {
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
                      (!newSupplierName.trim() ||
                        supplierNameError ||
                        creatingSupplier ||
                        phoneError ||
                        cleanPhone.length !== 9) &&
                        styles.modalConfirmDisabled,
                    ]}
                    onPress={handleCreateAndLinkSupplier}
                    disabled={
                      !newSupplierName.trim() ||
                      supplierNameError ||
                      creatingSupplier ||
                      phoneError ||
                      cleanPhone.length !== 9
                    }
                  >
                    <Text style={styles.modalConfirmText}>
                      {creatingSupplier ? "A criar..." : "Criar e Vincular"}
                    </Text>
                  </Pressable>
                </View>
              </View>
            )}
          </View>
        </ScrollView>
      </CenteredModal>

      {/* Modal Comprovativo de Compra */}
      <Modal
        visible={showPurchaseReceiptPrompt}
        transparent
        animationType="fade"
      >
        <View style={styles.modalOverlay}>
          <View style={styles.receiptModalBox}>
            <Text style={styles.receiptTitle}>Comprovativo de Compra</Text>

            <View style={styles.receiptCard}>
              <Text style={styles.receiptSupplier}>
                {selectedSupplierForReceipt?.name ?? "Fornecedor"}
              </Text>
              <Text style={styles.receiptDate}>
                {lastPurchase?.date.toLocaleDateString("pt-AO", {
                  day: "2-digit",
                  month: "long",
                  year: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </Text>

              <View style={styles.dashedDivider} />

              <View style={styles.receiptRow}>
                <Text style={styles.receiptLabel}>Produto</Text>
                <Text style={styles.receiptValue}>
                  {lastPurchase?.productName}
                </Text>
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
                  {lastPurchase?.unitCost.toLocaleString("pt-AO")} Kz
                </Text>
              </View>

              <View style={styles.dashedDivider} />

              <View style={styles.receiptTotalRow}>
                <Text style={styles.receiptTotalLabel}>Total Pago</Text>
                <Text style={styles.receiptTotalValue}>
                  {lastPurchase?.total.toLocaleString("pt-AO")} Kz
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
                style={styles.receiptWhatsBtn}
                onPress={handleReceiptWhatsApp}
              >
                <MessageCircle size={18} color="#fff" />
                <Text style={styles.receiptPrimaryText}>WhatsApp</Text>
              </Pressable>
              <Pressable
                style={styles.receiptPrimaryBtn}
                onPress={handleExportReceiptPDF}
                disabled={generatingReceipt}
              >
                {generatingReceipt ? (
                  <ActivityIndicator
                    size="small"
                    color={theme.colors.onPrimary}
                  />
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
        onConfirm={
          alertConfig.onConfirm ??
          (() => setAlertConfig((prev) => ({ ...prev, visible: false })))
        }
        onCancel={
          alertConfig.onCancel ??
          (() => setAlertConfig((prev) => ({ ...prev, visible: false })))
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  manageFamily: {
    backgroundColor: theme.colors.surfaceContainerLow,
    borderRadius: 14,
    padding: 14,
    alignItems: "center",
    marginBottom: 12,
  },
  manageFamilyText: {
    color: theme.colors.primary,
    fontWeight: "700",
    fontSize: 14,
  },
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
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
    justifyContent: "center",
    alignItems: "center",
  },
  editBtn: {
    width: 40,
    height: 40,
    borderRadius: theme.rounded.full,
    backgroundColor: theme.colors.surfaceContainerLow,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 8,
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: theme.rounded.full,
    justifyContent: "center",
    alignItems: "center",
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
    textAlign: "center",
    marginHorizontal: 8,
  },
  content: {
    paddingHorizontal: theme.spacing.marginMobile,
    paddingTop: theme.spacing.stackLg,
    paddingBottom: 40,
    gap: theme.spacing.stackLg,
  },
  profileCard: {
    backgroundColor: theme.colors.surfaceContainerLowest,
    borderRadius: theme.rounded.lg,
    padding: theme.spacing.stackLg,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
    alignItems: "center",
    gap: 10,
  },
  profilePhoto: { width: 88, height: 88, borderRadius: 44 },
  profilePhotoEmpty: {
    backgroundColor: theme.colors.surfaceContainerLow,
    alignItems: "center",
    justifyContent: "center",
  },
  profileName: {
    fontSize: 20,
    fontWeight: "800",
    color: theme.colors.onBackground,
    textAlign: "center",
  },
  statsRow: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "stretch",
    marginTop: 4,
  },
  stat: { flex: 1, alignItems: "center", gap: 2 },
  statValue: { fontSize: 18, fontWeight: "800", color: theme.colors.primary },
  statLabel: {
    fontSize: 11,
    color: theme.colors.onSurfaceVariant,
    textAlign: "center",
  },
  statDivider: {
    width: 1,
    height: 32,
    backgroundColor: theme.colors.outlineVariant,
  },
  actionEdit: {
    flex: 0.7,
    backgroundColor: theme.colors.surfaceContainerLowest,
    borderWidth: 1.5,
    borderColor: theme.colors.primary,
    gap: 8,
  },
  actionTextEdit: {
    ...theme.typography.labelBold,
    color: theme.colors.primary,
  },
  roundBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: theme.colors.primaryContainer,
    alignItems: "center",
    justifyContent: "center",
  },
  dayLabel: {
    fontSize: 12,
    fontWeight: "800",
    color: theme.colors.onSurfaceVariant,
    marginTop: 12,
    marginBottom: 2,
    textTransform: "uppercase",
  },
  receiptWhatsBtn: {
    flex: 1,
    height: 48,
    borderRadius: theme.rounded.default,
    backgroundColor: "#25D366",
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 6,
  },
  stockCard: {
    backgroundColor: theme.colors.surfaceContainerLowest,
    borderRadius: theme.rounded.lg,
    padding: theme.spacing.stackLg,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
    alignItems: "center",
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
    fontWeight: "400",
  },
  priceLabel: {
    ...theme.typography.labelBold,
    color: theme.colors.onBackground,
    marginTop: 4,
  },
  actionRow: {
    flexDirection: "row",
    gap: theme.spacing.stackMd,
  },
  actionBtn: {
    flex: 1,
    height: 40,
    borderRadius: theme.rounded.default,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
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
    lineHeight: 30,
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
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: theme.spacing.stackMd,
  },
  sectionTitle: {
    ...theme.typography.headlineMd,
    color: theme.colors.onBackground,
    fontSize: 16,
  },
  addSupplierBtn: {
    flexDirection: "row",
    alignItems: "center",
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
    fontStyle: "italic",
  },
  supplierRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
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
    flexDirection: "row",
    alignItems: "center",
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
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.surfaceContainer,
  },
  movLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  movIconCircle: {
    width: 36,
    height: 36,
    borderRadius: theme.rounded.full,
    justifyContent: "center",
    alignItems: "center",
  },
  movIconEntrada: {
    backgroundColor: "#E8F5E9",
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
    color: "#2e7d32",
  },
  movQtyOut: {
    color: theme.colors.error,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: theme.spacing.marginMobile,
  },
  modalBox: {
    width: "100%",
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
    flexDirection: "row",
    flexWrap: "wrap",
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
    fontWeight: "700",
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
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  inputFlex: {
    flex: 1,
  },
  helperToggle: {
    flexDirection: "row",
    alignItems: "center",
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
    flexDirection: "row",
    alignItems: "center",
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
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 4,
  },
  helperResult: {
    ...theme.typography.labelBold,
    color: theme.colors.primary,
    fontSize: 14,
  },
  helperConfirmBtn: {
    flexDirection: "row",
    alignItems: "center",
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
    alignSelf: "center",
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
    flexDirection: "row",
    justifyContent: "flex-end",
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
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "flex-end",
  },
  pickerBox: {
    backgroundColor: theme.colors.surfaceContainerLowest,
    borderTopLeftRadius: theme.rounded.lg,
    borderTopRightRadius: theme.rounded.lg,
    padding: theme.spacing.stackLg,
    gap: theme.spacing.stackMd,
  },
  pickerHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  pickerTitle: {
    ...theme.typography.headlineMd,
    color: theme.colors.onBackground,
  },
  pickerEmpty: {
    paddingVertical: 20,
    alignItems: "center",
  },
  pickerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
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
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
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
    width: "100%",
    backgroundColor: theme.colors.surfaceContainerLowest,
    borderRadius: theme.rounded.lg,
    padding: theme.spacing.stackLg,
    gap: theme.spacing.stackMd,
  },
  receiptTitle: {
    ...theme.typography.headlineMd,
    color: theme.colors.onBackground,
    textAlign: "center",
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
    borderStyle: "dashed",
    marginVertical: 8,
  },
  receiptRow: {
    flexDirection: "row",
    justifyContent: "space-between",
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
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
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
    flexDirection: "row",
    gap: theme.spacing.stackMd,
    marginTop: theme.spacing.stackSm,
  },
  receiptSecondaryBtn: {
    flex: 1,
    height: 48,
    borderRadius: theme.rounded.default,
    backgroundColor: theme.colors.surfaceContainerLow,
    justifyContent: "center",
    alignItems: "center",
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
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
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
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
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
    color: "#2e7d32",
    fontSize: 14,
    fontWeight: "700",
  },
  negativeProfit: {
    color: theme.colors.error,
  },
});
