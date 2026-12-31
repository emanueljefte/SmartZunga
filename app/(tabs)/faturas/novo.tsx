import { AppAlertModal } from "@/src/components/AppAlertModal";
import { CallSupplierModal } from "@/src/components/CallSupplierModal";
import { CenteredModal } from "@/src/components/CenteredModal";
import { ScreenHeader } from "@/src/components/ScreenHeader";
import { UndoToast } from "@/src/components/UndoToast";
import { VoiceInputButton } from "@/src/components/VoiceInputButton";
import { theme } from "@/src/constants/theme";
import { getUnitSuffix } from "@/src/constants/unit-labels";
import { db } from "@/src/db/client";
import { roundQty } from "@/src/db/stock";
import { BatchSection } from "@/src/components/BatchSection";
import { BatchRepository } from "@/src/repositories/batch.repository";
import { CustomerCreditRepository } from "@/src/repositories/customer-credit.repository";
import { CustomerRepository } from "@/src/repositories/customer.repository";
import { InsufficientStockError } from "@/src/repositories/inventory.repository";
import { InvoiceRepository } from "@/src/repositories/invoice.repository";
import { ProductRelationsRepository } from "@/src/repositories/product-relations.repository";
import {
  fullProductName,
  ProductRepository,
} from "@/src/repositories/product.repository";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { findBestMatch, ParsedVoiceResult } from "@/src/services/voice-processing.service";
import { isValidAngolaPhone } from "@/src/utils/validation";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import {
  AlertTriangle,
  BookOpen,
  ChevronDown,
  ChevronRight,
  LayoutGrid,
  List as ListIcon,
  Minus,
  Package,
  Plus,
  Search,
  User,
  Wallet,
  X,
} from "lucide-react-native";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

type Customer = { id: string; name: string; type: "cliente" | "fornecedor" };
type Product = {
  id: string;
  name: string;
  groupName: string | null;
  unit: string;
  kind: "venda" | "insumo" | "complemento";
  howMade?: "revenda" | "faco_sei" | "faco_nao_sei" | null;
  trackStock: boolean;
  salePrice: number;
  costPrice: number | null;
  photoUri: string | null;
  stock: number;
};
type Addon = { productId: string; addonId: string };
type CartLine = {
  productId: string;
  name: string;
  unitPrice: number;
  quantity: number;
  isAddon?: boolean;
};

type Row =
  | { key: string; type: "product"; product: Product; indent: boolean }
  | {
      key: string;
      type: "group";
      name: string;
      open: boolean;
      variants: number;
      inCart: number;
    }
  | { key: string; type: "addon"; product: Product; mainId: string };

const productRepo = new ProductRepository(db);
const customerRepo = new CustomerRepository(db);
const invoiceRepo = new InvoiceRepository(db);
const creditRepo = new CustomerCreditRepository(db);
const relationsRepo = new ProductRelationsRepository(db);

const FRACTIONABLE_UNITS = ["kg", "litro"];
const getIncrement = (unit: string) =>
  FRACTIONABLE_UNITS.includes(unit) ? 0.5 : 1;

// ───────────────────────── Linha de produto (memoizada) ─────────────────────────
type ProductRowProps = {
  product: Product;
  line: CartLine | undefined;
  indent: boolean;
  isAddon: boolean;
  /** Produto por leva: leva aberta ou não (undefined = não é por leva). */
  levaOpen?: boolean;
  onAdd: (p: Product) => boolean | void;
  onRemove: (id: string) => boolean | void;
  onStart: (action: () => boolean | void) => void;
  onStop: () => void;
  onEditQty: (p: Product, qty: number) => void;
};

const ProductRow = memo(function ProductRow({
  product: item,
  line,
  indent,
  isAddon,
  levaOpen,
  onAdd,
  onRemove,
  onStart,
  onStop,
  onEditQty,
}: ProductRowProps) {
  const label = indent || isAddon ? item.name : fullProductName(item);
  const soldOut = item.trackStock && item.stock <= 0;

  return (
    <View
      style={[
        styles.productRow,
        indent && styles.productRowIndent,
        isAddon && styles.productRowAddon,
      ]}
    >
      {!isAddon &&
        (item.photoUri ? (
          <Image
            source={{ uri: item.photoUri }}
            style={styles.productThumb}
            resizeMethod="resize"
          />
        ) : (
          <View style={styles.productThumbPlaceholder}>
            <Package color={theme.colors.outline} size={24} />
          </View>
        ))}
      <Pressable style={styles.productInfo} onPress={() => onAdd(item)}>
        <Text style={styles.productName}>
          {isAddon ? "+ " : ""}
          {label}
        </Text>
        <Text style={styles.productPrice}>
          {item.salePrice > 0
            ? `${item.salePrice.toLocaleString("pt-AO")} Kz / ${getUnitSuffix(item.unit, 1)}`
            : "Grátis"}
        </Text>
        {!isAddon && (
          <Text
            style={[
              styles.productStockText,
              soldOut && { color: theme.colors.error },
            ]}
          >
            {!item.trackStock
              ? levaOpen === undefined
                ? "Sem controlo de stock"
                : levaOpen
                  ? "Leva em curso"
                  : "Sem leva aberta"
              : soldOut
                ? "Esgotado"
                : `Stock: ${roundQty(item.stock)} ${getUnitSuffix(item.unit, item.stock)}`}
          </Text>
        )}
      </Pressable>

      {line ? (
        <View style={styles.stepper}>
          <Pressable
            style={({ pressed }) => [
              styles.stepperBtn,
              pressed && styles.pressed,
            ]}
            onPressIn={() => onStart(() => onRemove(item.id))}
            onPressOut={onStop}
          >
            <Minus color={theme.colors.onPrimary} size={16} />
          </Pressable>

          <Pressable
            style={styles.stepperValueContainer}
            onPress={() => onEditQty(item, line.quantity)}
            hitSlop={8}
          >
            <Text style={styles.stepperValue}>{line.quantity}</Text>
          </Pressable>

          <Pressable
            style={({ pressed }) => [
              styles.stepperBtn,
              pressed && styles.pressed,
            ]}
            onPressIn={() => onStart(() => onAdd(item))}
            onPressOut={onStop}
          >
            <Plus color={theme.colors.onPrimary} size={16} />
          </Pressable>
        </View>
      ) : (
        <Pressable
          style={({ pressed }) => [styles.addBtn, pressed && styles.pressed]}
          onPress={() => onAdd(item)}
        >
          <Plus color={theme.colors.primary} size={20} />
        </Pressable>
      )}
    </View>
  );
});

export default function NovaFatura() {
  const insets = useSafeAreaInsets();
  const [products, setProducts] = useState<Product[]>([]);
  const [addons, setAddons] = useState<Addon[]>([]);
  const [openLevas, setOpenLevas] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState("");
  const [viewMode, setViewMode] = useState<"list" | "grid">("list");
  const [openGroups, setOpenGroups] = useState<Set<string>>(new Set());
  const [cart, setCart] = useState<CartLine[]>([]);
  const [saving, setSaving] = useState(false);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(
    null,
  );
  const [paymentStatus, setPaymentStatus] = useState<"pago" | "caderneta">(
    "pago",
  );
  const [cashGiven, setCashGiven] = useState("");
  const [creditBalance, setCreditBalance] = useState(0);
  const [useCredit, setUseCredit] = useState(false);
  const [changeChoice, setChangeChoice] = useState<"devolvido" | "credito">(
    "devolvido",
  );

  const [showCustomerPicker, setShowCustomerPicker] = useState(false);
  const [showPay, setShowPay] = useState(false);
  const [showNewCustomerForm, setShowNewCustomerForm] = useState(false);
  const [newCustomerName, setNewCustomerName] = useState("");
  const [newCustomerPhone, setNewCustomerPhone] = useState("");
  const [creatingCustomer, setCreatingCustomer] = useState(false);
  const [insufficient, setInsufficient] = useState<{
    product: Product;
    available: number;
  } | null>(null);
  const [levaAlert, setLevaAlert] = useState<Product | null>(null);
  const [shortCash, setShortCash] = useState(false);
  const [restAsk, setRestAsk] = useState(false);
  const [customerDebt, setCustomerDebt] = useState(0);
  const [levaTarget, setLevaTarget] = useState<Product | null>(null);
  const [supplierProduct, setSupplierProduct] = useState<Product | null>(null);
  const [undoState, setUndoState] = useState<{
    line: CartLine;
    timeoutRef: ReturnType<typeof setTimeout>;
  } | null>(null);

  const [editingQuantityProduct, setEditingQuantityProduct] =
    useState<Product | null>(null);
  const [customQtyText, setCustomQtyText] = useState("");

  const { repeatFrom } = useLocalSearchParams<{ repeatFrom?: string }>();

  // ── Fonte de verdade do carrinho: ref síncrono. O "segurar +" dispara a ação
  // a cada 120ms; ler `cart` do render ficava desatualizado e deixava passar o stock.
  const cartRef = useRef<CartLine[]>([]);
  const productsRef = useRef<Product[]>([]);
  const openLevasRef = useRef<Set<string>>(new Set());
  openLevasRef.current = openLevas;
  productsRef.current = products;
  const updateCart = useCallback((fn: (prev: CartLine[]) => CartLine[]) => {
    const next = fn(cartRef.current);
    cartRef.current = next;
    setCart(next);
  }, []);

  const pressActiveRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const nameError =
    newCustomerName.length > 0 && !/^[A-Za-zÀ-ÿ\s]+$/.test(newCustomerName);
  const phoneError =
    newCustomerPhone.length > 0 && !isValidAngolaPhone(newCustomerPhone);

  // ── Totais, crédito e troco
  const total = cart.reduce(
    (sum, line) => sum + line.unitPrice * line.quantity,
    0,
  );
  const creditUsed =
    useCredit && selectedCustomer ? Math.min(creditBalance, total) : 0;
  const payable = Math.max(0, total - creditUsed);
  const givenNum = Number(cashGiven.replace(/\D/g, "")) || 0;
  const change = Math.max(0, givenNum - payable);
  const canLeaveChange = !!selectedCustomer;

  const loadData = useCallback(async () => {
    const [all, cust, levas] = await Promise.all([
      productRepo.findAllForSale(),
      customerRepo.findAll(),
      new BatchRepository(db).listOpen().catch(() => []),
    ]);
    setOpenLevas(new Set(levas.map((l) => l.productId)));
    setProducts(all as Product[]);
    setCustomers(cust.filter((c) => c.type === "cliente"));
    const mains = all.filter((p) => p.kind === "venda").map((p) => p.id);
    const rel = await relationsRepo.getAddonsForProducts(mains);
    setAddons(rel.map((r) => ({ productId: r.productId, addonId: r.addonId })));
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData]),
  );

  useEffect(() => {
    return () => stopAutoChange();
  }, []);

  useEffect(() => {
    if (!selectedCustomer) {
      setPaymentStatus("pago");
      setUseCredit(false);
      setCreditBalance(0);
      setCustomerDebt(0);
      setChangeChoice("devolvido");
      return;
    }
    invoiceRepo
      .getDebtsForCustomer(selectedCustomer.id)
      .then((rows) =>
        setCustomerDebt(
          rows.reduce((sum, r) => sum + (r.total - r.paidAmount), 0),
        ),
      )
      .catch(() => setCustomerDebt(0));
    creditRepo.getBalance(selectedCustomer.id).then((b) => {
      setCreditBalance(b);
      setUseCredit(false);
    });
  }, [selectedCustomer]);

  useEffect(() => {
    if (!showCustomerPicker) {
      setShowNewCustomerForm(false);
      setNewCustomerName("");
      setNewCustomerPhone("");
    }
  }, [showCustomerPicker]);

  // Sem cliente não há onde guardar o troco.
  useEffect(() => {
    if (!canLeaveChange && changeChoice === "credito")
      setChangeChoice("devolvido");
  }, [canLeaveChange, changeChoice]);

  useEffect(() => {
    if (!repeatFrom) return;
    invoiceRepo.findWithItems(repeatFrom).then((prev) => {
      updateCart(() =>
        prev.items.map((i) => ({
          productId: i.productId,
          name: i.productName,
          unitPrice: i.unitPrice,
          quantity: i.quantity,
        })),
      );
    });
  }, [repeatFrom, updateCart]);

  // ── Regras de stock (centralizadas)
  const findProduct = useCallback(
    (id: string) => productsRef.current.find((p) => p.id === id),
    [],
  );

  function showInsufficient(product: Product) {
    stopAutoChange();
    setInsufficient({
      product,
      available: Math.max(0, roundQty(product.stock)),
    });
  }

  /** Tenta fixar a quantidade de um produto; devolve false se passar do stock. */
  const setQuantity = useCallback(
    (product: Product, quantity: number): boolean => {
      const qty = roundQty(quantity);
      // Produto por leva: só se vende com uma leva aberta.
      if (
        qty > 0 &&
        product.kind === "venda" &&
        product.howMade === "faco_nao_sei" &&
        !product.trackStock &&
        !openLevasRef.current.has(product.id)
      ) {
        stopAutoChange();
        setLevaAlert(product);
        return false;
      }
      if (product.trackStock && qty > product.stock + 1e-9) {
        showInsufficient(product);
        return false;
      }
      updateCart((prev) => {
        const exists = prev.some((l) => l.productId === product.id);
        if (qty <= 0) return prev.filter((l) => l.productId !== product.id);
        if (exists)
          return prev.map((l) =>
            l.productId === product.id ? { ...l, quantity: qty } : l,
          );
        return [
          ...prev,
          {
            productId: product.id,
            name: fullProductName(product),
            unitPrice: product.salePrice,
            quantity: qty,
            isAddon: product.kind === "complemento",
          },
        ];
      });
      return true;
    },
    [updateCart],
  );

  const addOne = useCallback(
    (product: Product) => {
      const current =
        cartRef.current.find((l) => l.productId === product.id)?.quantity ?? 0;
      // Stock mais recente (o da linha pode estar desatualizado) e teto para produtos sem controlo.
      const fresh =
        productsRef.current.find((p) => p.id === product.id) ?? product;
      const next = current + getIncrement(fresh.unit);
      if (!fresh.trackStock && next > 9999) return false;
      return setQuantity(fresh, next);
    },
    [setQuantity],
  );

  // Remove complementos que ficaram sem produto principal no carrinho.
  const pruneOrphanAddons = useCallback(
    (lines: CartLine[]) => {
      const mainsInCart = new Set(
        lines.filter((l) => !l.isAddon).map((l) => l.productId),
      );
      return lines.filter(
        (l) =>
          !l.isAddon ||
          addons.some(
            (a) => a.addonId === l.productId && mainsInCart.has(a.productId),
          ),
      );
    },
    [addons],
  );

  const removeOne = useCallback(
    (productId: string) => {
      const line = cartRef.current.find((l) => l.productId === productId);
      const product = findProduct(productId);
      if (!line || !product) return false;
      const inc = getIncrement(product.unit);
      const next = roundQty(line.quantity - inc);

      if (next <= 1e-9) {
        stopAutoChange();
        updateCart((prev) =>
          pruneOrphanAddons(prev.filter((l) => l.productId !== productId)),
        );
        setUndoState({
          line,
          timeoutRef: setTimeout(() => setUndoState(null), 5000),
        });
        return false;
      }
      updateCart((prev) =>
        prev.map((l) =>
          l.productId === productId ? { ...l, quantity: next } : l,
        ),
      );
      return true;
    },
    [findProduct, pruneOrphanAddons, updateCart],
  );

  /**
   * Segurar + / −: repete enquanto o dedo está no botão. Pára sozinho quando a acção
   * diz que chegou ao limite, quando o dedo sai (mesmo que o onPressOut se perca)
   * e, por segurança, ao fim de 8 s.
   */
  const startAutoChange = useCallback((action: () => boolean | void) => {
    stopAutoChange();
    pressActiveRef.current = true;
    if (action() === false) {
      pressActiveRef.current = false;
      return;
    }
    let ticks = 0;
    timerRef.current = setTimeout(() => {
      intervalRef.current = setInterval(() => {
        ticks += 1;
        if (!pressActiveRef.current || ticks > 65 || action() === false)
          stopAutoChange();
      }, 120);
    }, 350);
  }, []);

  const stopAutoChange = useCallback(() => {
    pressActiveRef.current = false;
    if (timerRef.current) clearTimeout(timerRef.current);
    if (intervalRef.current) clearInterval(intervalRef.current);
    timerRef.current = null;
    intervalRef.current = null;
  }, []);

  const openQuantityEditor = useCallback((product: Product, qty: number) => {
    stopAutoChange();
    setEditingQuantityProduct(product);
    setCustomQtyText(String(qty));
  }, []);

  function handleSetCustomQuantity() {
    if (!editingQuantityProduct) return;
    const product = editingQuantityProduct;
    const parsed = parseFloat(customQtyText.replace(",", "."));
    setEditingQuantityProduct(null);

    if (isNaN(parsed) || parsed <= 0) {
      updateCart((prev) =>
        pruneOrphanAddons(prev.filter((l) => l.productId !== product.id)),
      );
      return;
    }
    // Unidades inteiras não aceitam 1.5
    const value = FRACTIONABLE_UNITS.includes(product.unit)
      ? parsed
      : Math.floor(parsed);
    if (value <= 0) return;
    setQuantity(product, value);
  }

  function handleUndo() {
    if (!undoState) return;
    clearTimeout(undoState.timeoutRef);
    updateCart((prev) => [...prev, undoState.line]);
    setUndoState(null);
  }

  function handleVoiceCommand(result: ParsedVoiceResult) {
    if (!result.item) {
      Alert.alert(
        "Voz não reconhecida",
        `Não conseguimos identificar o produto na frase: "${result.rawText}"`,
      );
      return;
    }

    const matchedProduct = findBestMatch(
      result.item,
      products.filter((p) => p.kind === "venda"),
      (p) => fullProductName(p),
    );

    if (!matchedProduct) {
      Alert.alert(
        "Produto não encontrado",
        `Não encontramos "${result.item}" no teu catálogo. Desejas pesquisar manualmente?`,
        [
          { text: "Cancelar", style: "cancel" },
          { text: "Pesquisar", onPress: () => setSearch(result.item!) },
        ],
      );
      return;
    }

    const current =
      cartRef.current.find((l) => l.productId === matchedProduct.id)
        ?.quantity ?? 0;
    setQuantity(matchedProduct, current + (result.quantidade ?? 1));
  }

  async function handleEmitir(opts?: { rest?: "pago" | "divida" }) {
    if (cartRef.current.length === 0 || saving) return;
    const shortfall =
      paymentStatus !== "caderneta" && givenNum > 0 && givenNum < payable;
    // Crédito não chegou e não disse quanto entregou: perguntar se o resto foi pago.
    if (
      !opts?.rest &&
      paymentStatus !== "caderneta" &&
      selectedCustomer &&
      creditUsed > 0 &&
      payable > 0 &&
      givenNum === 0
    ) {
      setRestAsk(true);
      return;
    }
    const asDebt =
      paymentStatus === "caderneta" || shortfall || opts?.rest === "divida";
    if (asDebt && !selectedCustomer) {
      setShortCash(true);
      return;
    }
    setSaving(true);
    try {
      const capped = Math.min(givenNum, payable);
      const invoiceId = await invoiceRepo.create({
        customerId: selectedCustomer?.id,
        paymentStatus: asDebt ? "caderneta" : paymentStatus,
        initialPaidAmount: asDebt ? capped : undefined,
        creditUsed: creditUsed || undefined,
        cashGiven: givenNum || undefined,
        changeToCredit:
          changeChoice === "credito" && canLeaveChange && change > 0
            ? change
            : undefined,
        items: cartRef.current.map((l) => ({
          productId: l.productId,
          productName: l.name,
          quantity: l.quantity,
          unitPrice: l.unitPrice,
        })),
      });
      router.replace({
        pathname: `/(tabs)/faturas/${invoiceId}` as any,
        params: { fresh: "1" },
      });
    } catch (err) {
      setSaving(false);
      if (err instanceof InsufficientStockError) {
        await loadData();
        const product = productsRef.current.find(
          (p) =>
            fullProductName(p) === err.productName ||
            p.name === err.productName,
        );
        if (product) {
          setInsufficient({ product, available: Math.max(0, err.available) });
          return;
        }
      }
      Alert.alert(
        "Erro",
        err instanceof Error ? err.message : "Não foi possível criar a fatura.",
      );
    }
  }

  async function handleCreateAndSelectCustomer() {
    if (!newCustomerName.trim() || creatingCustomer || nameError || phoneError)
      return;
    setCreatingCustomer(true);
    try {
      const customerId = await customerRepo.create({
        type: "cliente",
        name: newCustomerName.trim(),
        phone:
          newCustomerPhone.length > 0
            ? newCustomerPhone.replace(/\D/g, "")
            : undefined,
      });
      const created: Customer = {
        id: customerId,
        name: newCustomerName.trim(),
        type: "cliente",
      };
      setCustomers((prev) => [...prev, created]);
      setSelectedCustomer(created);
      setNewCustomerName("");
      setNewCustomerPhone("");
      setShowNewCustomerForm(false);
      setShowCustomerPicker(false);
    } catch {
      Alert.alert("Erro", "Não foi possível criar o cliente.");
    } finally {
      setCreatingCustomer(false);
    }
  }

  // ── Lista: variedades agrupadas (Gasosa > Laranja, Côco...) e complementos sob o principal
  const term = search.toLowerCase().trim();
  const rows = useMemo<Row[]>(() => {
    const byId = new Map(products.map((p) => [p.id, p]));
    const inCart = new Map(cart.map((l) => [l.productId, l]));
    const matches = products.filter(
      (p) =>
        p.kind === "venda" && fullProductName(p).toLowerCase().includes(term),
    );
    const out: Row[] = [];
    const seenGroups = new Set<string>();

    const pushProduct = (p: Product, indent: boolean) => {
      out.push({ key: p.id, type: "product", product: p, indent });
      if (inCart.has(p.id)) {
        for (const a of addons.filter((x) => x.productId === p.id)) {
          const ap = byId.get(a.addonId);
          // Complemento grátis (sal…) vai implícito em toda a venda: não aparece aqui.
          if (ap && ap.salePrice > 0)
            out.push({
              key: `${p.id}:${ap.id}`,
              type: "addon",
              product: ap,
              mainId: p.id,
            });
        }
      }
    };

    for (const p of matches) {
      if (!p.groupName) {
        pushProduct(p, false);
        continue;
      }
      if (seenGroups.has(p.groupName)) continue;
      seenGroups.add(p.groupName);
      const variants = matches.filter((m) => m.groupName === p.groupName);
      const open = term.length > 0 || openGroups.has(p.groupName);
      out.push({
        key: `g:${p.groupName}`,
        type: "group",
        name: p.groupName,
        open,
        variants: variants.length,
        inCart: variants.reduce(
          (s, v) => s + (inCart.get(v.id)?.quantity ?? 0),
          0,
        ),
      });
      if (open) variants.forEach((v) => pushProduct(v, true));
    }
    return out;
  }, [products, addons, cart, term, openGroups]);

  useEffect(() => {
    AsyncStorage.getItem("fatura_view_mode")
      .then((v) => { if (v === "grid" || v === "list") setViewMode(v); })
      .catch(() => {});
  }, []);
  const changeViewMode = (m: "list" | "grid") => {
    setViewMode(m);
    AsyncStorage.setItem("fatura_view_mode", m).catch(() => {});
  };

  // Grelha: todos os produtos lado a lado (variedades incluídas); complementos pagos aparecem junto do principal no carrinho.
  const gridRows = useMemo(() => {
    const byId = new Map(products.map((p) => [p.id, p]));
    const inCart = new Set(cart.map((l) => l.productId));
    const out: { key: string; product: Product; isAddon: boolean }[] = [];
    for (const p of products) {
      if (p.kind !== "venda" || !fullProductName(p).toLowerCase().includes(term)) continue;
      out.push({ key: p.id, product: p, isAddon: false });
      if (inCart.has(p.id)) {
        for (const a of addons.filter((x) => x.productId === p.id)) {
          const ap = byId.get(a.addonId);
          if (ap && ap.salePrice > 0) out.push({ key: `${p.id}:${ap.id}`, product: ap, isAddon: true });
        }
      }
    }
    return out;
  }, [products, addons, cart, term]);

  const toggleGroup = useCallback((name: string) => {
    setOpenGroups((prev) => {
      const next = new Set(prev);
      next.has(name) ? next.delete(name) : next.add(name);
      return next;
    });
  }, []);

  const lineOf = (id: string) => cart.find((l) => l.productId === id);
  const hasProducts = products.some((p) => p.kind === "venda");

  const fixedTop = (
    <View>
      {/* Seletor de Cliente / Caderneta */}
      <Pressable
        style={({ pressed }) => [
          styles.customerSelector,
          pressed && styles.pressed,
        ]}
        onPress={() => setShowCustomerPicker(true)}
      >
        <User color={theme.colors.primary} size={20} />
        <Text style={styles.customerSelectorText}>
          {selectedCustomer
            ? selectedCustomer.name
            : "Sem cliente (venda avulsa)"}
        </Text>
        <ChevronRight color={theme.colors.outline} size={18} />
      </Pressable>

      {/* Busca com voz */}
      <View style={styles.header}>
        <View style={styles.searchBox}>
          <Search color={theme.colors.outline} size={20} />
          <TextInput
            style={styles.searchInput}
            placeholder="Procurar produto..."
            placeholderTextColor={theme.colors.placeholder}
            value={search}
            onChangeText={setSearch}
          />
          {search.length > 0 && (
            <Pressable onPress={() => setSearch("")} hitSlop={8}>
              <X size={18} color={theme.colors.outline} />
            </Pressable>
          )}
        </View>
        <Pressable
          style={styles.viewToggle}
          onPress={() => changeViewMode(viewMode === "list" ? "grid" : "list")}
          hitSlop={6}
          accessibilityLabel={viewMode === "list" ? "Ver em grelha" : "Ver em lista"}
        >
          {viewMode === "list" ? (
            <LayoutGrid size={20} color={theme.colors.primary} />
          ) : (
            <ListIcon size={20} color={theme.colors.primary} />
          )}
        </Pressable>
        <VoiceInputButton onResult={handleVoiceCommand} size={44} context="fatura" />
      </View>
    </View>
  );

  const header = (
    <View>
      {/* Pagamento (só com cliente) */}
      {selectedCustomer && (
        <View style={styles.paymentRow}>
          <Pressable
            style={[
              styles.paymentChip,
              paymentStatus === "pago" && styles.paymentChipActive,
            ]}
            onPress={() => {
              setPaymentStatus("pago");
              setCashGiven("");
            }}
          >
            <Wallet
              size={16}
              color={
                paymentStatus === "pago"
                  ? theme.colors.onPrimary
                  : theme.colors.onSurface
              }
            />
            <Text
              style={[
                styles.paymentChipText,
                paymentStatus === "pago" && styles.paymentChipTextActive,
              ]}
            >
              Pago agora
            </Text>
          </Pressable>

          <Pressable
            style={[
              styles.paymentChip,
              paymentStatus === "caderneta" &&
                styles.paymentChipActiveCaderneta,
            ]}
            onPress={() => {
              setPaymentStatus("caderneta");
              setCashGiven("");
            }}
          >
            <BookOpen
              size={16}
              color={
                paymentStatus === "caderneta"
                  ? theme.colors.onPrimary
                  : theme.colors.onSurface
              }
            />
            <Text
              style={[
                styles.paymentChipText,
                paymentStatus === "caderneta" && styles.paymentChipTextActive,
              ]}
            >
              Caderneta (a receber)
            </Text>
          </Pressable>
        </View>
      )}

      {selectedCustomer && paymentStatus === "caderneta" && (
        <View style={styles.cadInfo}>
          <BookOpen size={18} color={theme.colors.primary} />
          <View style={{ flex: 1 }}>
            <Text style={styles.cadInfoLabel}>
              Total na caderneta de {selectedCustomer.name}
            </Text>
            <Text style={styles.cadInfoValue}>
              {customerDebt > 0
                ? `${customerDebt.toLocaleString("pt-AO")} Kz a receber`
                : "Sem dívidas"}
            </Text>
          </View>
        </View>
      )}

      {/* Caderneta: quanto já pagou agora (opcional) */}
      {selectedCustomer && paymentStatus === "caderneta" && cart.length > 0 && (
        <View style={styles.partialPayRow}>
          <Text style={styles.partialPayLabel}>
            Pagou alguma coisa agora? (opcional)
          </Text>
          <TextInput
            style={styles.partialPayInput}
            placeholder="Ex.: 0 Kz"
            placeholderTextColor={theme.colors.placeholder}
            keyboardType="numeric"
            value={cashGiven}
            onChangeText={(text) => setCashGiven(text.replace(/\D/g, ""))}
          />
        </View>
      )}
    </View>
  );

  const emptyView = (
            !hasProducts ? (
              <View style={styles.noProducts}>
                <View style={styles.noProductsIconCircle}>
                  <Package color={theme.colors.outline} size={36} />
                </View>
                <Text style={styles.noProductsTitle}>
                  Ainda não tens produtos
                </Text>
                <Text style={styles.noProductsSubtext}>
                  Regista o teu primeiro produto para começares a vender.
                </Text>
                <Pressable
                  style={({ pressed }) => [
                    styles.noProductsCta,
                    pressed && styles.pressed,
                  ]}
                  onPress={() =>
                    router.push({
                      pathname: "/(tabs)/estoque/novo",
                      params: { returnTo: "/(tabs)/faturas/novo" },
                    })
                  }
                >
                  <Plus size={20} color={theme.colors.onPrimary} />
                  <Text style={styles.noProductsCtaText}>
                    Criar Primeiro Produto
                  </Text>
                </Pressable>
              </View>
            ) : search.length > 0 ? (
              <View style={styles.noResults}>
                <Text style={styles.noResultsText}>
                  Nenhum produto encontrado para "{search}"
                </Text>
                <Pressable
                  style={({ pressed }) => [
                    styles.createProductBtn,
                    pressed && styles.pressed,
                  ]}
                  onPress={() =>
                    router.push({
                      pathname: "/(tabs)/estoque/novo",
                      params: {
                        prefillName: search,
                        returnTo: "/(tabs)/faturas/novo",
                      },
                    })
                  }
                >
                  <Plus size={16} color={theme.colors.primary} />
                  <Text style={styles.createProductBtnText}>
                    Registar "{search}" como novo produto
                  </Text>
                </Pressable>
              </View>
            ) : null
  );

  const gridView = (
    <FlatList
      key="grid"
      data={gridRows}
      numColumns={3}
      keyExtractor={(r) => r.key}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{ paddingBottom: 120, paddingHorizontal: 12 }}
      ListHeaderComponent={header}
      ListEmptyComponent={emptyView}
      renderItem={({ item }) => {
        const p = item.product;
        const line = lineOf(p.id);
        const soldOut = p.trackStock && p.stock <= 0;
        return (
          <View style={styles.tileWrap}>
            <Pressable
              style={({ pressed }) => [styles.tile, line && styles.tileOn, pressed && styles.pressed]}
              onPress={() => addOne(p)}
              onLongPress={() => line && openQuantityEditor(p, line.quantity)}
              delayLongPress={350}
            >
              {item.isAddon || !p.photoUri ? (
                <View style={styles.tileImgPlaceholder}>
                  {item.isAddon ? <Plus color={theme.colors.outline} size={26} /> : <Package color={theme.colors.outline} size={30} />}
                </View>
              ) : (
                <Image source={{ uri: p.photoUri }} style={styles.tileImg} resizeMethod="resize" />
              )}
              {soldOut && (
                <View style={styles.tileSoldOut}><Text style={styles.tileSoldOutText}>Esgotado</Text></View>
              )}
              {line && (
                <View style={styles.tileBadge}><Text style={styles.tileBadgeText}>{line.quantity}</Text></View>
              )}
              {line && (
                <Pressable
                  style={styles.tileMinus}
                  onPressIn={() => startAutoChange(() => removeOne(p.id))}
                  onPressOut={stopAutoChange}
                  hitSlop={6}
                >
                  <Minus color={theme.colors.onPrimary} size={14} />
                </Pressable>
              )}
              <Text style={styles.tileName} numberOfLines={2}>{item.isAddon ? "+ " : ""}{fullProductName(p)}</Text>
              <Text style={styles.tilePrice}>{p.salePrice > 0 ? `${p.salePrice.toLocaleString("pt-AO")} Kz` : "Grátis"}</Text>
            </Pressable>
          </View>
        );
      }}
    />
  );

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: theme.colors.background }}
      behavior="padding"
    >
      <View style={[styles.container, { paddingTop: insets.top }]}>
        <ScreenHeader title="Registar Venda" />
        {fixedTop}

        {viewMode === "grid" ? gridView : (
        <FlatList
          data={rows}
          keyExtractor={(r) => r.key}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: 120 }}
          initialNumToRender={12}
          maxToRenderPerBatch={10}
          windowSize={7}
          removeClippedSubviews
          ListHeaderComponent={header}
          ListEmptyComponent={emptyView}
          renderItem={({ item }) => {
            if (item.type === "group") {
              return (
                <Pressable
                  style={styles.groupRow}
                  onPress={() => toggleGroup(item.name)}
                >
                  <Text style={styles.groupName}>{item.name}</Text>
                  <Text style={styles.groupMeta}>
                    {item.variants}{" "}
                    {item.variants === 1 ? "variedade" : "variedades"}
                    {item.inCart > 0 ? ` · ${item.inCart} no carrinho` : ""}
                  </Text>
                  <ChevronDown
                    size={18}
                    color={theme.colors.outline}
                    style={{
                      transform: [{ rotate: item.open ? "180deg" : "0deg" }],
                    }}
                  />
                </Pressable>
              );
            }
            return (
              <View style={{ paddingHorizontal: 16 }}>
                <ProductRow
                  product={item.product}
                  line={lineOf(item.product.id)}
                  indent={item.type === "product" && item.indent}
                  isAddon={item.type === "addon"}
                  levaOpen={
                    item.product.howMade === "faco_nao_sei" &&
                    !item.product.trackStock
                      ? openLevas.has(item.product.id)
                      : undefined
                  }
                  onAdd={addOne}
                  onRemove={removeOne}
                  onStart={startAutoChange}
                  onStop={stopAutoChange}
                  onEditQty={openQuantityEditor}
                />
              </View>
            );
          }}
        />
        )}

        {/* Rodapé fixo */}
        {cart.length > 0 && (
          <View style={[styles.footer]}>
            <View>
              <Text style={styles.footerLabel}>
                {creditUsed > 0
                  ? `Total (−${creditUsed.toLocaleString("pt-AO")} crédito)`
                  : "Total a Pagar"}
              </Text>
              <Text style={styles.footerTotal}>
                {(creditUsed > 0 ? payable : total).toLocaleString("pt-AO")} Kz
              </Text>
            </View>

            <Pressable
              style={styles.payLink}
              onPress={() => setShowPay(true)}
              hitSlop={8}
            >
              <Wallet size={16} color={theme.colors.primary} />
              <Text style={styles.payLinkText}>
                {givenNum > 0
                  ? change > 0
                    ? `Troco ${change.toLocaleString("pt-AO")}`
                    : "Entregue"
                  : creditBalance > 0 && selectedCustomer
                    ? "Troco/crédito"
                    : "Troco"}
              </Text>
            </Pressable>

            <Pressable
              style={({ pressed }) => [
                styles.confirmBtn,
                saving && { opacity: 0.5 },
                pressed && !saving && styles.pressed,
              ]}
              onPress={() => handleEmitir()}
              disabled={saving}
            >
              <Text style={styles.confirmText}>
                {saving ? "A emitir..." : "Emitir Fatura"}
              </Text>
            </Pressable>
          </View>
        )}

        <UndoToast
          visible={!!undoState}
          message={`${undoState?.line.name} removido`}
          onUndo={handleUndo}
          onExpire={() => setUndoState(null)}
        />

        {/* Pagamento: valor entregue, troco e crédito (só quando é preciso) */}
        <CenteredModal visible={showPay} onClose={() => setShowPay(false)}>
          <Text style={styles.pickerTitle}>Pagamento</Text>
          <Text style={styles.modalSubtitle}>
            Total: {payable.toLocaleString("pt-AO")} Kz
          </Text>

          {selectedCustomer && creditBalance > 0 && cart.length > 0 && (
            <View style={styles.creditRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.partialPayLabel}>Usar troco guardado</Text>
                <Text style={styles.creditHint}>
                  {selectedCustomer.name} tem{" "}
                  {creditBalance.toLocaleString("pt-AO")} Kz a favor
                </Text>
              </View>
              <Switch value={useCredit} onValueChange={setUseCredit} />
            </View>
          )}

          {cart.length > 0 && paymentStatus !== "caderneta" && (
            <View style={styles.partialPayRow}>
              <Text style={styles.partialPayLabel}>
                {paymentStatus === "caderneta"
                  ? "Pagou alguma coisa agora? (opcional)"
                  : "Cliente entregou (para calcular o troco)"}
              </Text>
              <TextInput
                style={styles.partialPayInput}
                placeholder={
                  paymentStatus === "caderneta"
                    ? "Ex.: 0 Kz"
                    : `Ex.: ${payable.toLocaleString("pt-AO")} Kz`
                }
                placeholderTextColor={theme.colors.placeholder}
                keyboardType="numeric"
                value={cashGiven}
                onChangeText={(text) => setCashGiven(text.replace(/\D/g, ""))}
              />
              {paymentStatus !== "caderneta" &&
                givenNum > 0 &&
                givenNum < payable && (
                  <View style={styles.changeBox}>
                    <Text style={styles.changeTitle}>
                      Entreguei: {givenNum.toLocaleString("pt-AO")} Kz
                    </Text>
                    <Text style={[styles.creditHint, { color: theme.colors.error }]}>
                      {selectedCustomer
                        ? `Faltam ${(payable - givenNum).toLocaleString("pt-AO")} Kz: ficam em dívida na caderneta de ${selectedCustomer.name}.`
                        : `Faltam ${(payable - givenNum).toLocaleString("pt-AO")} Kz. Escolhe um cliente: o resto fica em caderneta.`}
                    </Text>
                  </View>
                )}
              {change > 0 && (
                <View style={styles.changeBox}>
                  <Text style={styles.changeTitle}>
                    Troco: {change.toLocaleString("pt-AO")} Kz
                  </Text>
                  <View style={styles.paymentRow}>
                    <Pressable
                      style={[
                        styles.paymentChip,
                        changeChoice === "devolvido" &&
                          styles.paymentChipActive,
                      ]}
                      onPress={() => setChangeChoice("devolvido")}
                    >
                      <Text
                        style={[
                          styles.paymentChipText,
                          changeChoice === "devolvido" &&
                            styles.paymentChipTextActive,
                        ]}
                      >
                        Dei o troco
                      </Text>
                    </Pressable>
                    <Pressable
                      style={[
                        styles.paymentChip,
                        changeChoice === "credito" &&
                          styles.paymentChipActiveCaderneta,
                        !canLeaveChange && { opacity: 0.4 },
                      ]}
                      disabled={!canLeaveChange}
                      onPress={() => setChangeChoice("credito")}
                    >
                      <Text
                        style={[
                          styles.paymentChipText,
                          changeChoice === "credito" &&
                            styles.paymentChipTextActive,
                        ]}
                      >
                        Ficou guardado
                      </Text>
                    </Pressable>
                  </View>
                  {!canLeaveChange && (
                    <Text style={styles.creditHint}>
                      Escolhe um cliente para guardar o troco.
                    </Text>
                  )}
                </View>
              )}
            </View>
          )}
          <Pressable
            style={styles.modalPrimaryBtn}
            onPress={() => setShowPay(false)}
          >
            <Text style={styles.modalPrimaryBtnText}>Feito</Text>
          </Pressable>
        </CenteredModal>

        {/* Alterar quantidade */}
        <CenteredModal
          visible={!!editingQuantityProduct}
          onClose={() => setEditingQuantityProduct(null)}
        >
          <Text style={styles.pickerTitle}>Alterar Quantidade</Text>
          <Text style={styles.modalSubtitle}>
            {editingQuantityProduct
              ? fullProductName(editingQuantityProduct)
              : ""}
          </Text>
          <TextInput
            style={styles.customQtyInput}
            keyboardType="numeric"
            value={customQtyText}
            onChangeText={(text) =>
              setCustomQtyText(text.replace(/[^0-9.,]/g, ""))
            }
            autoFocus
            selectTextOnFocus
          />
          <View style={styles.modalActions}>
            <Pressable
              style={styles.modalCancel}
              onPress={() => setEditingQuantityProduct(null)}
            >
              <Text style={styles.modalCancelText}>Cancelar</Text>
            </Pressable>
            <Pressable
              style={styles.modalConfirm}
              onPress={handleSetCustomQuantity}
            >
              <Text style={styles.modalConfirmText}>Confirmar</Text>
            </Pressable>
          </View>
        </CenteredModal>

        {/* Escolher / criar cliente */}
        <CenteredModal
          visible={showCustomerPicker}
          onClose={() => setShowCustomerPicker(false)}
        >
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
                <Text style={styles.pickerRowText}>
                  Sem cliente (venda avulsa)
                </Text>
              </Pressable>

              <FlatList
                keyboardShouldPersistTaps="handled"
                nestedScrollEnabled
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

              <Pressable
                style={styles.newCustomerBtn}
                onPress={() => setShowNewCustomerForm(true)}
              >
                <Plus size={18} color={theme.colors.primary} />
                <Text style={styles.newCustomerBtnText}>
                  Registar novo cliente
                </Text>
              </Pressable>

              <Pressable
                style={styles.pickerClose}
                onPress={() => setShowCustomerPicker(false)}
              >
                <Text style={styles.pickerCloseText}>Cancelar</Text>
              </Pressable>
            </>
          ) : (
            <View style={styles.newCustomerForm}>
              <Text style={styles.pickerTitle}>Novo Cliente</Text>

              <Text style={styles.modalLabel}>Nome do cliente</Text>
              <TextInput
                style={[
                  styles.modalInput,
                  nameError && {
                    borderColor: theme.colors.error,
                    borderWidth: 1.5,
                  },
                ]}
                value={newCustomerName}
                onChangeText={(text) =>
                  setNewCustomerName(text.replace(/[^A-Za-zÀ-ÿ\s]/g, ""))
                }
                autoFocus
                placeholder="Ex: Maria Manuel"
                placeholderTextColor={theme.colors.placeholder}
              />
              {nameError && (
                <Text style={styles.errorText}>
                  O nome deve conter apenas letras
                </Text>
              )}

              <Text style={styles.modalLabel}>Telefone</Text>
              <TextInput
                style={[
                  styles.modalInput,
                  phoneError && {
                    borderColor: theme.colors.error,
                    borderWidth: 1.5,
                  },
                ]}
                keyboardType="phone-pad"
                value={newCustomerPhone}
                onChangeText={(text) => {
                  const digits = text.replace(/\D/g, "");
                  if (digits.length > 0 && digits[0] !== "9") return;
                  setNewCustomerPhone(digits);
                }}
                placeholder="9XXXXXXXX"
                placeholderTextColor={theme.colors.placeholder}
                maxLength={9}
              />
              {phoneError && (
                <Text style={styles.errorText}>
                  Deve começar com 9 e ter exatamente 9 dígitos
                </Text>
              )}

              <View style={styles.modalActions}>
                <Pressable
                  style={styles.modalCancel}
                  onPress={() => setShowNewCustomerForm(false)}
                >
                  <Text style={styles.modalCancelText}>Voltar</Text>
                </Pressable>
                <Pressable
                  style={[
                    styles.modalConfirm,
                    (!newCustomerName.trim() ||
                      nameError ||
                      phoneError ||
                      creatingCustomer) && { opacity: 0.6 },
                  ]}
                  onPress={handleCreateAndSelectCustomer}
                  disabled={
                    !newCustomerName.trim() ||
                    nameError ||
                    phoneError ||
                    creatingCustomer
                  }
                >
                  <Text style={styles.modalConfirmText}>
                    {creatingCustomer ? "A criar..." : "Criar e Selecionar"}
                  </Text>
                </Pressable>
              </View>
            </View>
          )}
        </CenteredModal>

        {/* Stock insuficiente */}
        <AppAlertModal
          visible={!!levaAlert}
          type="warning"
          title="Abre uma leva primeiro"
          message={
            levaAlert
              ? `${fullProductName(levaAlert)} vende-se por levas. Regista a leva (o que gastaste) para poderes vender e saber o lucro.`
              : ""
          }
          showCancel
          confirmText="Abrir leva"
          cancelText="Cancelar"
          onConfirm={() => {
            // Abre a leva aqui mesmo (modal): o carrinho e a rota ficam intactos.
            const p = levaAlert;
            setLevaAlert(null);
            if (p) setLevaTarget(p);
          }}
          onCancel={() => setLevaAlert(null)}
        />
        <AppAlertModal
          visible={shortCash}
          type="warning"
          title="Escolhe um cliente"
          message="Para registar uma dívida na caderneta é preciso escolher o cliente."
          confirmText="Escolher cliente"
          onConfirm={() => {
            setShortCash(false);
            setShowPay(false);
            setShowCustomerPicker(true);
          }}
          onCancel={() => setShortCash(false)}
        />
        <AppAlertModal
          visible={restAsk}
          type="info"
          title="Falta pagar o resto"
          message={`O crédito cobre ${creditUsed.toLocaleString("pt-AO")} Kz. Faltam ${payable.toLocaleString("pt-AO")} Kz. O cliente pagou esse valor?`}
          showCancel
          confirmText="Sim, pagou"
          cancelText="Ficou em dívida"
          onConfirm={() => {
            setRestAsk(false);
            handleEmitir({ rest: "pago" });
          }}
          onCancel={() => {
            setRestAsk(false);
            handleEmitir({ rest: "divida" });
          }}
        />
        {levaTarget && (
          <BatchSection
            key={levaTarget.id}
            productId={levaTarget.id}
            hideCard
            onStarted={async () => {
              const p = levaTarget;
              const levas = await new BatchRepository(db)
                .listOpen()
                .catch(() => []);
              const set = new Set(levas.map((l) => l.productId));
              openLevasRef.current = set;
              setOpenLevas(set);
              if (set.has(p.id)) {
                const cur =
                  cartRef.current.find((l) => l.productId === p.id)?.quantity ??
                  0;
                setQuantity(p, cur + 1);
              }
            }}
            onDismiss={() => {
              // Dá tempo ao modal de fechar antes de desmontar (evita ficar "preso" no ecrã).
              setTimeout(() => setLevaTarget(null), 350);
            }}
          />
        )}
        <CenteredModal
          visible={!!insufficient}
          onClose={() => setInsufficient(null)}
        >
          <View style={styles.insufficientHeader}>
            <AlertTriangle size={22} color={theme.colors.error} />
            <Text style={styles.pickerTitle}>Stock insuficiente</Text>
          </View>
          <Text style={styles.modalSubtitle}>
            Só tens {insufficient?.available ?? 0}{" "}
            {getUnitSuffix(
              insufficient?.product.unit ?? "unidade",
              insufficient?.available ?? 0,
            )}{" "}
            de {insufficient ? fullProductName(insufficient.product) : ""}.
          </Text>

          {insufficient && insufficient.available > 0 && (
            <Pressable
              style={styles.modalSecondaryBtn}
              onPress={() => {
                setQuantity(
                  { ...insufficient.product, stock: insufficient.available },
                  insufficient.available,
                );
                setInsufficient(null);
              }}
            >
              <Text style={styles.modalSecondaryBtnText}>
                Vender só {insufficient.available}
              </Text>
            </Pressable>
          )}

          <Pressable
            style={styles.modalPrimaryBtn}
            onPress={() => {
              const target = insufficient?.product;
              setInsufficient(null);
              if (target) {
                router.push({
                  pathname: `/(tabs)/estoque/produto/${target.id}` as any,
                  params: { returnTo: "/(tabs)/faturas/novo" },
                });
              }
            }}
          >
            <Text style={styles.modalPrimaryBtnText}>Repor Stock Agora</Text>
          </Pressable>

          <Pressable
            style={styles.modalSecondaryBtn}
            onPress={() => {
              setSupplierProduct(insufficient?.product ?? null);
              setInsufficient(null);
            }}
          >
            <Text style={styles.modalSecondaryBtnText}>
              Ligar ao Fornecedor
            </Text>
          </Pressable>

          <Pressable
            style={styles.pickerClose}
            onPress={() => setInsufficient(null)}
          >
            <Text style={styles.pickerCloseText}>Cancelar</Text>
          </Pressable>
        </CenteredModal>

        <CallSupplierModal
          visible={!!supplierProduct}
          productId={supplierProduct?.id ?? null}
          productName={
            supplierProduct ? fullProductName(supplierProduct) : undefined
          }
          onClose={() => setSupplierProduct(null)}
        />
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  viewToggle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: theme.colors.surfaceContainerLow,
    alignItems: "center",
    justifyContent: "center",
  },
  tileWrap: { width: "33.3333%", padding: 4 },
  tile: {
    backgroundColor: theme.colors.surfaceContainerLowest,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: theme.colors.outlineVariant,
    overflow: "hidden",
    paddingBottom: 8,
  },
  tileOn: { borderColor: theme.colors.primary },
  tileImg: { width: "100%", aspectRatio: 1 },
  tileImgPlaceholder: {
    width: "100%",
    aspectRatio: 1,
    backgroundColor: theme.colors.surfaceContainerLow,
    alignItems: "center",
    justifyContent: "center",
  },
  tileName: { fontSize: 12, fontWeight: "700", color: theme.colors.onBackground, paddingHorizontal: 8, marginTop: 6, minHeight: 30 },
  tilePrice: { fontSize: 12, color: theme.colors.primary, fontWeight: "700", paddingHorizontal: 8, marginTop: 2 },
  tileBadge: {
    position: "absolute",
    top: 6,
    right: 6,
    minWidth: 24,
    height: 24,
    borderRadius: 12,
    paddingHorizontal: 6,
    backgroundColor: theme.colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  tileBadgeText: { color: theme.colors.onPrimary, fontSize: 13, fontWeight: "800" },
  tileMinus: {
    position: "absolute",
    top: 6,
    left: 6,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: "rgba(0,0,0,0.55)",
    alignItems: "center",
    justifyContent: "center",
  },
  tileSoldOut: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    aspectRatio: 1,
    backgroundColor: "rgba(255,255,255,0.7)",
    alignItems: "center",
    justifyContent: "center",
  },
  tileSoldOutText: { fontSize: 12, fontWeight: "800", color: theme.colors.error },
  payLink: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: theme.colors.surfaceContainerLow,
  },
  payLinkText: { fontSize: 12, fontWeight: "700", color: theme.colors.primary },
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: theme.colors.surfaceContainerLow,
    alignItems: "center",
    justifyContent: "center",
  },
  textTitle: {
    fontSize: 17,
    fontWeight: "700",
    color: theme.colors.onBackground,
  },
  customerSelector: {
    flexDirection: "row",
    alignItems: "center",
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
    fontWeight: "600",
    color: theme.colors.onSurface,
  },
  header: {
    flexDirection: "row",
    paddingHorizontal: 16,
    gap: 10,
    marginBottom: 12,
  },
  searchBox: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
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
    flexDirection: "row",
    paddingHorizontal: 16,
    gap: 8,
    marginBottom: 12,
  },
  paymentChip: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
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
    fontWeight: "600",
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
    fontWeight: "600",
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
    flexDirection: "row",
    alignItems: "center",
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
    alignItems: "center",
    justifyContent: "center",
  },
  productInfo: {
    flex: 1,
  },
  productName: {
    fontSize: 14,
    fontWeight: "600",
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
    alignItems: "center",
    justifyContent: "center",
  },
  stepper: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: theme.colors.primary,
    borderRadius: 18,
    overflow: "hidden",
  },
  stepperBtn: {
    width: 32,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
  },
  stepperValueContainer: {
    paddingHorizontal: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  stepperValue: {
    fontSize: 13,
    fontWeight: "700",
    color: theme.colors.onPrimary,
  },
  footer: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: theme.colors.surfaceContainerLowest,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: theme.colors.outlineVariant,
    elevation: 8,
  },
  footerLabel: {
    fontSize: 11,
    color: theme.colors.onSurfaceVariant,
    fontWeight: "600",
  },
  footerTotal: {
    fontSize: 18,
    fontWeight: "800",
    color: theme.colors.onBackground,
  },
  confirmBtn: {
    backgroundColor: theme.colors.primary,
    borderRadius: 22,
    paddingHorizontal: 24,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  confirmText: {
    color: theme.colors.onPrimary,
    fontSize: 14,
    fontWeight: "700",
  },
  noProducts: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 40,
    paddingHorizontal: 20,
    gap: 8,
  },
  noProductsIconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: theme.colors.surfaceContainerLow,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  noProductsTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: theme.colors.onSurface,
  },
  noProductsSubtext: {
    fontSize: 13,
    color: theme.colors.onSurfaceVariant,
    textAlign: "center",
    marginBottom: 8,
  },
  noProductsCta: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: theme.colors.primary,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 14,
    gap: 8,
  },
  noProductsCtaText: {
    color: theme.colors.onPrimary,
    fontSize: 14,
    fontWeight: "700",
  },
  noResults: {
    padding: 20,
    alignItems: "center",
    gap: 10,
  },
  noResultsText: {
    fontSize: 13,
    color: theme.colors.onSurfaceVariant,
    textAlign: "center",
  },
  createProductBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: theme.colors.surfaceContainerLow,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
  },
  createProductBtnText: {
    fontSize: 13,
    fontWeight: "600",
    color: theme.colors.primary,
  },
  pickerOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "flex-end",
  },
  pickerBox: {
    backgroundColor: theme.colors.surfaceContainerLowest,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    maxHeight: "85%",
  },
  pickerTitle: {
    fontSize: 16,
    fontWeight: "700",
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
    fontWeight: "500",
  },
  newCustomerBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 16,
    justifyContent: "center",
  },
  newCustomerBtnText: {
    fontSize: 14,
    fontWeight: "600",
    color: theme.colors.primary,
  },
  pickerClose: {
    paddingVertical: 12,
    alignItems: "center",
    marginTop: 4,
  },
  pickerCloseText: {
    fontSize: 14,
    fontWeight: "600",
    color: theme.colors.outline,
  },
  newCustomerForm: {
    gap: 8,
  },
  modalLabel: {
    fontSize: 12,
    fontWeight: "600",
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
    flexDirection: "row",
    gap: 10,
    marginTop: 16,
  },
  modalCancel: {
    flex: 1,
    backgroundColor: theme.colors.surfaceContainerLow,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: "center",
  },
  modalCancelText: {
    fontSize: 14,
    fontWeight: "600",
    color: theme.colors.onSurfaceVariant,
  },
  modalConfirm: {
    flex: 1,
    backgroundColor: theme.colors.primary,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: "center",
  },
  modalConfirmText: {
    fontSize: 14,
    fontWeight: "600",
    color: theme.colors.onPrimary,
  },
  customQtyInput: {
    backgroundColor: theme.colors.surfaceContainerLow,
    borderRadius: 12,
    paddingHorizontal: 16,
    height: 48,
    fontSize: 18,
    fontWeight: "700",
    color: theme.colors.onSurface,
    textAlign: "center",
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
    marginBottom: 8,
  },
  insufficientHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 4,
  },
  modalPrimaryBtn: {
    backgroundColor: theme.colors.primary,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: "center",
    marginBottom: 8,
  },
  modalPrimaryBtnText: {
    color: theme.colors.onPrimary,
    fontSize: 14,
    fontWeight: "700",
  },
  modalSecondaryBtn: {
    backgroundColor: theme.colors.surfaceContainerLow,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: "center",
    marginBottom: 4,
  },
  modalSecondaryBtnText: {
    color: theme.colors.onSurface,
    fontSize: 14,
    fontWeight: "600",
  },
  pressed: {
    opacity: 0.85,
  },
  pickerOverlayCenter: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.55)",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 20,
  },
  centerContainer: {
    width: "100%",
    maxWidth: 360,
    alignItems: "center",
  },
  pickerBoxCenter: {
    width: "100%",
    backgroundColor: theme.colors.surfaceContainerLowest,
    borderRadius: 20,
    padding: 20,
    elevation: 10,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 10,
  },
  productRowIndent: {
    marginLeft: 14,
    backgroundColor: theme.colors.surfaceContainerLow,
  },
  productRowAddon: {
    marginLeft: 28,
    paddingVertical: 8,
    borderStyle: "dashed",
  },
  groupRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginHorizontal: 16,
    marginBottom: 8,
    paddingHorizontal: 14,
    paddingVertical: 14,
    borderRadius: 14,
    backgroundColor: theme.colors.surfaceContainerLow,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
  },
  groupName: { fontSize: 14, fontWeight: "700", color: theme.colors.onSurface },
  groupMeta: { flex: 1, fontSize: 12, color: theme.colors.onSurfaceVariant },
  creditRow: {
    flexDirection: "row",
    alignItems: "center",
    marginHorizontal: 16,
    marginBottom: 12,
    padding: 12,
    gap: 12,
    borderRadius: 12,
    backgroundColor: theme.colors.surfaceContainerLow,
  },
  cadInfo: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginHorizontal: 16,
    marginBottom: 12,
    padding: 12,
    borderRadius: 12,
    backgroundColor: theme.colors.surfaceContainerLow,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
  },
  cadInfoLabel: { fontSize: 12, color: theme.colors.onSurfaceVariant },
  cadInfoValue: { fontSize: 15, fontWeight: "800", color: theme.colors.primary },
  creditHint: {
    fontSize: 11,
    color: theme.colors.onSurfaceVariant,
    marginTop: 2,
  },
  changeBox: { marginTop: 10, gap: 8 },
  changeTitle: { fontSize: 15, fontWeight: "800", color: theme.colors.primary },
});
