import { CategoryPicker } from "@/src/components/CategoryPicker";
import { PriceAdvice } from "@/src/components/PriceAdvice";
import {
  ProductMode,
  ProductModeCards,
} from "@/src/components/ProductModeCards";
import {
  DEFAULT_PRODUCT_OPTIONS,
  parseOptions,
  ProductOptions,
  PurchaseUnitCard,
  purchaseUnitValid,
} from "@/src/components/ProductOptionsCard";
import { ProductPhotoPicker } from "@/src/components/ProductPhotoPicker";
import { ScreenHeader } from "@/src/components/ScreenHeader";
import theme from "@/src/constants/theme";
import { getPriceLabel } from "@/src/constants/unit-labels";
import { getVariantTerm, termText } from "@/src/constants/variant-terms";
import { db } from "@/src/db/client";
import { getAllCategories } from "@/src/repositories/product-category.repository";
import { ProductRepository } from "@/src/repositories/product.repository";
import { formatThousands, parseThousands } from "@/src/utils/number-format";
import { isValidProductName } from "@/src/utils/validation";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { Check } from "lucide-react-native";
import { useCallback, useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const productRepo = new ProductRepository(db);
const MAX_VALUE = 1000000; // Teto de 1 Milhão Kz

const UNITS = [
  { value: "unidade", label: "Unidade" },
  { value: "kg", label: "Kg" },
  { value: "litro", label: "Litro" },
  { value: "pacote", label: "Pacote/Saco" },
] as const;

export default function EditarProduto() {
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();

  const [name, setName] = useState("");
  const [unit, setUnit] = useState<(typeof UNITS)[number]["value"]>("unidade");
  const [salePrice, setSalePrice] = useState("");
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [options, setOptions] = useState<ProductOptions>(
    DEFAULT_PRODUCT_OPTIONS,
  );
  const [mode, setMode] = useState<ProductMode>("revenda");
  const [currentCost, setCurrentCost] = useState(0);
  const [catNames, setCatNames] = useState<Record<string, string>>({});

  // Focus states para destacar inputs ao focar
  const [isNameFocused, setIsNameFocused] = useState(false);
  const [isPriceFocused, setIsPriceFocused] = useState(false);

  // Recarrega sempre que o ecrã volta ao foco (ex.: depois de gerir sabores), para não
  // guardar por cima dados antigos do produto.
  useFocusEffect(
    useCallback(() => {
      if (!id) return;

      productRepo.findById(id).then((p) => {
        if (!p) return;
        setName(p.name);
        setUnit(p.unit);

        // Formata o preço inicial carregado com pontos de milhar
        const initialPrice = p.salePrice ? formatThousands(p.salePrice) : "";
        setSalePrice(initialPrice);

        setPhotoUri(p.photoUri ?? null);
        setCategoryId(p.categoryId ?? null);
        setOptions({
          kind: p.kind,
          trackStock: p.trackStock,
          groupName: p.groupName ?? "",
          purchaseLabel: p.purchaseLabel ?? "",
          purchaseFactor: p.purchaseFactor > 1 ? String(p.purchaseFactor) : "",
          purchaseCost: "",
        });
        setMode(p.howMade ?? "revenda");
        setCurrentCost(p.costPrice ?? 0);
      });
      getAllCategories()
        .then((cs: any[]) =>
          setCatNames(Object.fromEntries(cs.map((c) => [c.id, c.name]))),
        )
        .catch(() => {});
    }, [id]),
  );

  /**
   * Garante que o nome do produto comece obrigatoriamente com uma letra/caractere alfabético.
   * Se o primeiro caractere for número ou símbolo, remove-o automaticamente.
   */
  const handleNameChange = (text: string) => {
    if (text.length > 0) {
      // Se o primeiro caractere não for uma letra (A-Z ou acentuadas), remove-o
      const cleanText = text.replace(/^[^a-zA-ZÀ-ÿ]+/, "");
      setName(cleanText);
    } else {
      setName("");
    }
  };

  /**
   * Formata número inteiro com pontos de milhar (limite até 1.000.000)
   */
  const formatNumberWithDots = (value: string): string => {
    const raw = value.replace(/[^0-9]/g, "");
    if (!raw) return "";
    const numeric = parseInt(raw, 10);
    if (numeric > MAX_VALUE) {
      return formatThousands(MAX_VALUE);
    }
    return formatThousands(numeric);
  };

  const handlePriceChange = (text: string) => {
    const formatted = formatNumberWithDots(text);
    setSalePrice(formatted);
  };

  const parseNumericInput = (val: string): number => {
    if (!val) return 0;
    return parseThousands(val);
  };

  const parsedSalePrice = parseNumericInput(salePrice);
  const term = termText(
    getVariantTerm(categoryId ? catNames[categoryId] : null),
  );
  // Custo conhecido: o que acabaste de escrever (por embalagem) ou o que já está guardado.
  const typedCost = parseInt(options.purchaseCost || "0", 10) || 0;
  const typedFactor = parseFloat(options.purchaseFactor.replace(",", ".")) || 0;
  const adviceCost =
    typedCost > 0
      ? typedCost /
        (options.purchaseLabel.trim() && typedFactor > 0 ? typedFactor : 1)
      : currentCost;

  // Validações estritas: nome deve começar por caracteres válidos e preço > 0
  const nameError = name.trim().length > 0 && !isValidProductName(name);
  const isInsumo = options.kind === "insumo";
  const isFamily = options.groupName.trim().length > 0;
  const canSave =
    name.trim().length > 0 &&
    !nameError &&
    (options.kind !== "venda" || parsedSalePrice > 0) &&
    purchaseUnitValid(options) &&
    // Insumo com stock controlado: o custo de compra é obrigatório (já tem, ou preenche aqui).
    (!isInsumo ||
      !options.trackStock ||
      currentCost > 0 ||
      (parseInt(options.purchaseCost || "0", 10) || 0) > 0);

  function selectMode(m: ProductMode) {
    setMode(m);
    setOptions({
      ...options,
      trackStock: m !== "faco_nao_sei",
      ...(m === "revenda"
        ? {}
        : { purchaseLabel: "", purchaseFactor: "", purchaseCost: "" }),
    });
  }

  async function handleSave() {
    if (!canSave || saving) return;
    setSaving(true);
    try {
      const parsed = parseOptions(options);
      await productRepo.update(id, {
        name: name.trim(),
        unit,
        salePrice: isInsumo ? 0 : parsedSalePrice,
        photoUri,
        categoryId,
        ...parsed,
        groupName: isFamily ? options.groupName.trim() : null,
        howMade: options.kind === "venda" ? mode : "revenda",
      });
      router.back();
    } catch {
      Alert.alert("Erro", "Não foi possível guardar as alterações.");
      setSaving(false);
    }
  }

  return (
    <View style={{ flex: 1 }}>
      <KeyboardAvoidingView
        style={styles.container}
        behavior="padding"
        keyboardVerticalOffset={0}
      >
        {/* Header com Safe Area real */}
        <View
          style={{
            paddingTop: insets.top,
            backgroundColor: theme.colors.background,
          }}
        >
          <ScreenHeader title="Editar Produto" />
        </View>

        <ScrollView
          contentContainerStyle={[
            styles.content,
            { paddingBottom: insets.bottom + 110 },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Picker de Foto */}
          <View style={styles.photoSection}>
            <ProductPhotoPicker
              productId={id}
              photoUri={photoUri}
              onChange={setPhotoUri}
            />
          </View>

          {/* Grupo 1: Identificação */}
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Identificação</Text>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>
                Nome do produto <Text style={styles.required}>*</Text>
              </Text>
              <TextInput
                style={[
                  styles.input,
                  isNameFocused && styles.inputFocused,
                  nameError && styles.inputError,
                ]}
                value={name}
                onChangeText={handleNameChange}
                onFocus={() => setIsNameFocused(true)}
                onBlur={() => setIsNameFocused(false)}
                placeholder="Ex: Coca-Cola 33cl"
                placeholderTextColor={theme.colors.placeholder}
              />
              {nameError && (
                <Text style={styles.errorText}>
                  O nome deve começar com letras e não pode conter apenas
                  números.
                </Text>
              )}
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Categoria</Text>
              <CategoryPicker
                categoryId={categoryId}
                onChange={setCategoryId}
              />
            </View>
          </View>

          {options.kind === "venda" && (
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>{term.Many} disponíveis</Text>
              {isFamily ? (
                <>
                  <View style={styles.inputGroup}>
                    <Text style={styles.label}>
                      Produto (ex: {term.family})
                    </Text>
                    <TextInput
                      style={styles.input}
                      value={options.groupName}
                      onChangeText={(t) =>
                        setOptions({ ...options, groupName: t })
                      }
                      placeholderTextColor={theme.colors.placeholder}
                    />
                    <Text style={styles.errorText}>
                      O nome lá em cima é {term.o} deste produto.
                    </Text>
                  </View>
                  <Pressable
                    style={styles.famBtn}
                    onPress={() =>
                      router.push({
                        pathname: "/(tabs)/estoque/familia",
                        params: {
                          groupName: options.groupName.trim(),
                          base: id,
                        },
                      })
                    }
                  >
                    <Text style={styles.famBtnText}>
                      Gerir {term.many} (adicionar, tirar, preços)
                    </Text>
                  </Pressable>
                </>
              ) : (
                <Pressable
                  style={styles.famBtn}
                  onPress={() =>
                    router.push({
                      pathname: "/(tabs)/estoque/familia",
                      params: { productId: id },
                    })
                  }
                >
                  <Text style={styles.famBtnText}>
                    {`Este produto tem ${term.many}? Criar ${term.many}`}
                  </Text>
                </Pressable>
              )}
            </View>
          )}

          {/* Grupo 2: Venda & Formato */}
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>
              {isInsumo ? "Unidade" : "Venda & Preço (Máx: 1.000.000 Kz)"}
            </Text>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>
                {isInsumo
                  ? "Em que unidade usas este insumo?"
                  : "Como vendes este produto?"}{" "}
                <Text style={styles.required}>*</Text>
              </Text>
              <View style={styles.unitRow}>
                {UNITS.map((u) => {
                  const isActive = unit === u.value;
                  return (
                    <Pressable
                      key={u.value}
                      style={({ pressed }) => [
                        styles.unitChip,
                        isActive && styles.unitChipActive,
                        pressed && styles.btnPressed,
                      ]}
                      onPress={() => {
                        setUnit(u.value);
                      }}
                    >
                      <Text
                        style={[
                          styles.unitChipText,
                          isActive && styles.unitChipTextActive,
                        ]}
                      >
                        {isActive ? "✓ " : ""}
                        {u.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {!isInsumo && (
              <View style={styles.inputGroup}>
                <Text style={styles.label}>
                  {getPriceLabel(unit)} (Kz){" "}
                  <Text style={styles.required}>*</Text>
                </Text>
                <PriceAdvice
                  cost={adviceCost}
                  price={parsedSalePrice}
                  onUse={(p) => setSalePrice(formatNumberWithDots(String(p)))}
                />
                <View
                  style={[
                    styles.priceInputContainer,
                    isPriceFocused && styles.inputFocused,
                    { marginTop: 10 },
                  ]}
                >
                  <Text style={styles.currencyPrefix}>Kz</Text>
                  <TextInput
                    style={styles.priceInput}
                    keyboardType="number-pad"
                    value={salePrice}
                    onChangeText={handlePriceChange}
                    onFocus={() => setIsPriceFocused(true)}
                    onBlur={() => setIsPriceFocused(false)}
                    placeholder="0"
                    placeholderTextColor={theme.colors.placeholder}
                  />
                </View>
              </View>
            )}
          </View>
          {options.kind === "venda" && (
            <ProductModeCards value={mode} onChange={selectMode} />
          )}

          {options.kind !== "venda" && (
            <View
              style={[
                styles.card,
                { flexDirection: "row", alignItems: "center", gap: 12 },
              ]}
            >
              <Text style={[styles.label, { flex: 1, marginBottom: 0 }]}>
                Controlar a quantidade em stock
              </Text>
              <Switch
                value={options.trackStock}
                onValueChange={(v) => setOptions({ ...options, trackStock: v })}
              />
            </View>
          )}

          {options.kind === "venda" && mode !== "revenda" && (
            <Text style={styles.errorText}>
              A receita, os insumos e os complementos mudam-se na ficha do
              produto.
            </Text>
          )}

          {options.kind === "complemento" && !options.trackStock && (
            <View style={styles.card}>
              <Text style={styles.label}>
                Quanto te custa cada um? (Kz, opcional)
              </Text>
              <TextInput
                style={styles.input}
                keyboardType="number-pad"
                value={options.purchaseCost}
                onChangeText={(t) =>
                  setOptions({
                    ...options,
                    purchaseCost: t.replace(/[^0-9]/g, ""),
                  })
                }
                placeholder={
                  currentCost > 0 ? `Atual: ${Math.round(currentCost)}` : "0"
                }
                placeholderTextColor={theme.colors.placeholder}
              />
            </View>
          )}

          {((isInsumo && options.trackStock) ||
            (options.kind === "complemento" && options.trackStock) ||
            (options.kind === "venda" && mode === "revenda")) && (
            <PurchaseUnitCard
              value={options}
              onChange={setOptions}
              unitLabel={unit === "unidade" ? "unidades" : unit}
              unitSingular={unit}
              uses={isInsumo}
            />
          )}
        </ScrollView>

        {/* Footer Fixo na Base */}
        <View style={[styles.footer]}>
          <Pressable
            style={({ pressed }) => [
              styles.saveBtn,
              !canSave && styles.saveBtnDisabled,
              pressed && canSave && styles.btnPressed,
            ]}
            onPress={handleSave}
            disabled={!canSave || saving}
          >
            <Text
              style={[
                styles.saveBtnText,
                !canSave && styles.saveBtnTextDisabled,
              ]}
            >
              {saving ? "A guardar..." : "Guardar Alterações"}
            </Text>
            {canSave && !saving && (
              <Check size={20} color={theme.colors.onPrimary} />
            )}
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  famBtn: {
    marginTop: 8,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: "center",
    backgroundColor: theme.colors.surfaceContainerLow,
  },
  famBtnText: { color: theme.colors.primary, fontWeight: "700", fontSize: 14 },
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingBottom: 12,
    backgroundColor: theme.colors.background,
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: theme.colors.surfaceContainerLow ?? "#f2f2f7",
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: {
    color: theme.colors.onBackground,
    fontSize: 17,
    fontWeight: "700",
    letterSpacing: -0.3,
  },
  content: {
    paddingHorizontal: 16,
    paddingTop: 8,
    gap: 16,
  },
  photoSection: {
    alignItems: "center",
    marginVertical: 8,
  },
  card: {
    backgroundColor: theme.colors.surfaceContainerLowest ?? "#ffffff",
    borderRadius: 16,
    padding: 16,
    gap: 14,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 1,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant ?? "rgba(0,0,0,0.05)",
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.8,
    color: theme.colors.primary,
    marginBottom: 2,
  },
  inputGroup: {
    gap: 6,
  },
  label: {
    color: theme.colors.onSurfaceVariant,
    fontSize: 13,
    fontWeight: "600",
  },
  input: {
    backgroundColor: theme.colors.surfaceContainerLow ?? "#f7f7f8",
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 13,
    fontSize: 15,
    color: theme.colors.onBackground,
    borderWidth: 1.5,
    borderColor: "transparent",
  },
  inputError: {
    borderColor: theme.colors.error,
  },
  errorText: {
    color: theme.colors.error,
    fontSize: 12,
    marginTop: 4,
  },
  required: {
    color: theme.colors.error,
  },
  priceInputContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: theme.colors.surfaceContainerLow ?? "#f7f7f8",
    borderRadius: theme.rounded.default,
    paddingHorizontal: 16,
    borderWidth: 1.5,
    borderColor: "transparent",
  },
  currencyPrefix: {
    fontSize: 15,
    fontWeight: "700",
    color: theme.colors.primary,
    marginRight: 8,
  },
  priceInput: {
    flex: 1,
    paddingVertical: 13,
    fontSize: 16,
    fontWeight: "600",
    color: theme.colors.onBackground,
  },
  inputFocused: {
    borderColor: theme.colors.primary,
    backgroundColor: theme.colors.surfaceContainerLowest ?? "#ffffff",
  },
  unitRow: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 8,
    flexWrap: "wrap",
  },
  unitChip: {
    backgroundColor: theme.colors.surfaceContainerLow ?? "#f7f7f8",
    borderRadius: 20,
    paddingVertical: 9,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant ?? "transparent",
  },
  unitChipActive: {
    backgroundColor: theme.colors.primaryContainer,
    borderColor: theme.colors.primary,
    borderWidth: 2,
  },
  unitChipText: {
    color: theme.colors.onSurfaceVariant,
    fontSize: 13,
    fontWeight: "500",
  },
  unitChipTextActive: {
    color: theme.colors.onSurface,
    fontWeight: "800",
  },
  footer: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: theme.colors.background,
    borderTopWidth: 1,
    borderTopColor: theme.colors.outlineVariant ?? "rgba(0,0,0,0.06)",
  },
  saveBtn: {
    flexDirection: "row",
    gap: 8,
    backgroundColor: theme.colors.primary,
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: theme.colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 3,
  },
  saveBtnDisabled: {
    backgroundColor: theme.colors.surfaceContainerLow ?? "#e5e5ea",
    shadowOpacity: 0,
    elevation: 0,
  },
  saveBtnText: {
    color: theme.colors.onPrimary,
    fontSize: 16,
    fontWeight: "700",
  },
  saveBtnTextDisabled: {
    color: theme.colors.outline ?? "#a1a1a6",
  },
  btnPressed: {
    opacity: 0.85,
    transform: [{ scale: 0.97 }],
  },
});
