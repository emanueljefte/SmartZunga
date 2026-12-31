import { ScreenHeader } from "@/src/components/ScreenHeader";
import { theme } from "@/src/constants/theme";
import { formatThousands, parseThousands } from "@/src/utils/number-format";
import { randomUUID } from "expo-crypto";
import { useFocusEffect, useLocalSearchParams } from "expo-router";
import {
  Check,
  ChevronLeft,
  Layers,
  Package,
  SlidersHorizontal,
  Tag,
} from "lucide-react-native";
import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View
} from "react-native";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";

import { CategoryPicker } from "@/src/components/CategoryPicker";
import { PriceAdvice } from "@/src/components/PriceAdvice";
import {
  ComposeValue,
  EMPTY_COMPOSE,
  ProductComposeCard,
} from "@/src/components/ProductComposeCard";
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
import { recipeToItems } from "@/src/components/RecipeEditor";
import {
  newVariant,
  VariantDraft,
  VariantsEditor,
} from "@/src/components/VariantsEditor";
import { VariantTermProvider } from "@/src/components/VariantTermContext";
import { getPriceLabel } from "@/src/constants/unit-labels";
import { getVariantTerm, termText } from "@/src/constants/variant-terms";
import { db } from "@/src/db/client";
import { InventoryRepository } from "@/src/repositories/inventory.repository";
import { getAllCategories } from "@/src/repositories/product-category.repository";
import { ProductRelationsRepository } from "@/src/repositories/product-relations.repository";
import {
  fullProductName,
  ProductRepository,
} from "@/src/repositories/product.repository";
import { consumeFormInProgress } from "@/src/utils/created-supply";
import { leaveToCaller } from "@/src/utils/navigation";
import { isValidProductName } from "@/src/utils/validation";

const productRepo = new ProductRepository(db);
const inventoryRepo = new InventoryRepository(db);
const relationsRepo = new ProductRelationsRepository(db);

/** Nome sem acentos, maiúsculas nem espaços a mais (para comparar). */
const normName = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

const MAX_VALUE = 1000000; // 1 Milhão Kz / Unidades limite

const UNITS = [
  { value: "unidade", label: "Unidade" },
  { value: "kg", label: "Kg" },
  { value: "litro", label: "Litro" },
  { value: "pacote", label: "Pacote/Saco" },
] as const;

export default function NovoProduto() {
  const insets = useSafeAreaInsets();
  const { prefillName, catId, returnTo } = useLocalSearchParams<{
    prefillName?: string;
    catId?: string;
    returnTo?: string;
  }>();

  const [name, setName] = useState("");
  const [unit, setUnit] = useState<(typeof UNITS)[number]["value"]>("unidade");
  const [salePrice, setSalePrice] = useState("");
  const [initialStock, setInitialStock] = useState("");
  const [saving, setSaving] = useState(false);
  const [draftId, setDraftId] = useState(() => randomUUID());
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [options, setOptions] = useState<ProductOptions>(
    DEFAULT_PRODUCT_OPTIONS,
  );
  const [hasVariants, setHasVariants] = useState(false);
  const [variants, setVariants] = useState<VariantDraft[]>([
    newVariant(),
    newVariant(),
  ]);
  const [packCount, setPackCount] = useState("");
  const [looseCount, setLooseCount] = useState("");
  const [compose, setCompose] = useState<ComposeValue>(EMPTY_COMPOSE);
  const [mode, setMode] = useState<ProductMode>("revenda");
  const [recipeUnit, setRecipeUnit] = useState(0);
  const [catNames, setCatNames] = useState<Record<string, string>>({});
  const [existingNames, setExistingNames] = useState<Record<string, string>>(
    {},
  );
  /** Cadastro rápido (uma pergunta por ecrã) ou formulário completo ("Mais opções"). */
  const [quick, setQuick] = useState(true);
  const [step, setStep] = useState(0);

  /**
   * Formata número inteiro com pontos de milhar (ex: 1500 -> 1.500)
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

  const handleStockChange = (text: string) => {
    const raw = text.replace(/[^0-9]/g, "");
    if (!raw) {
      setInitialStock("");
      return;
    }
    const numeric = parseInt(raw, 10);
    if (numeric > MAX_VALUE) {
      setInitialStock(MAX_VALUE.toString());
      return;
    }
    setInitialStock(numeric.toString());
  };

  const parseNumericInput = (val: string): number => {
    if (!val) return 0;
    return parseThousands(val);
  };

  function selectMode(m: ProductMode) {
    setMode(m);
    setOptions({
      ...options,
      trackStock: m !== "faco_nao_sei",
      ...(m === "revenda"
        ? {}
        : { purchaseLabel: "", purchaseFactor: "", purchaseCost: "" }),
    });
    setPackCount("");
    setLooseCount("");
  }

  const parsedSalePrice = parseNumericInput(salePrice);
  const packFactor = parseFloat(options.purchaseFactor.replace(",", ".")) || 0;
  // Com variedades, o nº de unidades por embalagem vem de cada variedade (não do cartão geral).
  const byPack =
    options.purchaseLabel.trim().length > 0 && (packFactor > 0 || hasVariants);
  // O campo de stock decide pela embalagem escolhida (não pelo factor), senão o valor "some" ao escrever o factor.
  const packMode = options.purchaseLabel.length > 0;
  const packNum = parseFloat(packCount.replace(",", ".")) || 0;
  const looseNum = parseInt(looseCount || "0", 10) || 0;
  const parsedStock =
    options.purchaseLabel.length > 0
      ? Math.round(packNum * packFactor + looseNum)
      : parseNumericInput(initialStock);
  const isInsumo = options.kind === "insumo";
  const familyMode = hasVariants && !isInsumo;
  const validVariants = variants.filter((v) => v.name.trim().length > 0);
  const variantsOk =
    validVariants.length >= 1 &&
    validVariants.every(
      (v) => parseNumericInput(v.price) > 0 || options.kind === "complemento",
    ) &&
    // Compra por embalagem: cada variedade diz quantas unidades saem de 1 e quantas soltas tem.
    (!packMode ||
      validVariants.every(
        (v) =>
          parseFloat(v.factor.replace(",", ".")) > 0 &&
          (!options.trackStock || v.loose !== ""),
      ));

  const catName = categoryId ? (catNames[categoryId] ?? null) : null;
  const term = termText(getVariantTerm(catName));
  /** Custo estimado de 1 unidade (0 = ainda não dá para calcular). */
  const variantCost = (v: VariantDraft) => {
    if (mode === "faco_sei") return recipeUnit;
    if (mode !== "revenda") return 0;
    const pc = parseInt(v.packCost || "0", 10) || 0;
    if (!(pc > 0)) return 0;
    const vf = parseFloat(v.factor.replace(",", ".")) || 1;
    return pc / (packMode ? vf : 1);
  };
  const singleCost = (() => {
    if (mode === "faco_sei") return recipeUnit;
    if (mode !== "revenda") return 0;
    const pc = parseInt(options.purchaseCost || "0", 10) || 0;
    if (!(pc > 0)) return 0;
    return pc / (packMode ? packFactor || 1 : 1);
  })();

  // Validação estrita: nome não pode ser vazio, não pode conter apenas números e deve começar por letras/caracteres válidos
  const nameError = name.trim().length > 0 && !isValidProductName(name);
  const canSave =
    name.trim().length > 0 &&
    !nameError &&
    (familyMode
      ? options.purchaseLabel.trim().length > 0 || !packMode
      : purchaseUnitValid(options)) &&
    (familyMode
      ? variantsOk
      : parsedSalePrice > 0 &&
        (!(packMode && options.trackStock) || looseCount !== ""));

  useFocusEffect(
    useCallback(() => {
      getAllCategories()
        .then((cs: any[]) =>
          setCatNames(Object.fromEntries(cs.map((c) => [c.id, c.name]))),
        )
        .catch(() => {});
      productRepo
        .findAllWithStockAndCategory()
        .then((ps) => {
          const m: Record<string, string> = {};
          for (const p of ps) {
            m[normName(fullProductName(p))] = fullProductName(p);
            if (p.groupName) m[normName(p.groupName)] = p.groupName;
          }
          setExistingNames(m);
        })
        .catch(() => {});
      // Voltou de "Novo insumo/complemento": mantém o que já tinha preenchido.
      if (consumeFormInProgress()) return;
      setName(prefillName ?? "");
      setCategoryId(catId ?? null);
      setUnit("unidade");
      setSalePrice("");
      setInitialStock("");
      setPhotoUri(null);
      setOptions(DEFAULT_PRODUCT_OPTIONS);
      setHasVariants(false);
      setVariants([newVariant(), newVariant()]);
      setPackCount("");
      setLooseCount("");
      setCompose(EMPTY_COMPOSE);
      setMode("revenda");
      setQuick(true);
      setStep(0);
      setSaving(false);
      setDraftId(randomUUID());
    }, [prefillName, catId]),
  );

  async function handleSave() {
    if (!canSave || saving) return;
    setSaving(true);

    try {
      const createdIds: string[] = [];
      const createdKeys: (string | undefined)[] = [];
      const common = {
        unit,
        photoUri,
        categoryId,
        howMade: mode,
        ...parseOptions(options),
      };
      const baseCost = (pc: string, f: number) => {
        const c =
          parseInt(pc || "0", 10) ||
          parseInt(options.purchaseCost || "0", 10) ||
          0;
        return c > 0 ? c / (byPack ? f : 1) : 0;
      };
      if (familyMode) {
        // Sabores: cada um com o seu preço, custo, unidades por embalagem e stock.
        const drafts = validVariants.map((v) => {
          const vf = parseFloat(v.factor.replace(",", ".")) || packFactor || 1;
          const qty = parseFloat(v.stock.replace(",", ".")) || 0;
          const lo = parseInt(v.loose || "0", 10) || 0;
          return {
            v,
            vf,
            units: options.trackStock
              ? Math.round(byPack ? qty * vf + lo : qty)
              : 0,
          };
        });
        for (const [i, d] of drafts.entries()) {
          const vid = i === 0 ? draftId : randomUUID();
          const base = baseCost(d.v.packCost, d.vf);
          const cost = base;
          await productRepo.createWithId(vid, {
            ...common,
            name: d.v.name.trim(),
            groupName: name.trim(),
            salePrice: parseNumericInput(d.v.price),
            ...(byPack ? { purchaseFactor: d.vf } : {}),
            ...(cost > 0 ? { costPrice: cost } : {}),
          });
          if (d.units > 0)
            await inventoryRepo.addMovement({
              productId: vid,
              type: "entrada",
              quantity: d.units,
              reason: "stock inicial",
            });
          createdIds.push(vid);
          createdKeys.push(d.v.key);
        }
      } else {
        const base = baseCost("", packFactor || 1);
        const cost = base;
        await productRepo.createWithId(draftId, {
          ...common,
          name: name.trim(),
          groupName: null,
          salePrice: parsedSalePrice,
          ...(cost > 0 ? { costPrice: cost } : {}),
        });
        if (options.trackStock && parsedStock > 0) {
          await inventoryRepo.addMovement({
            productId: draftId,
            type: "entrada",
            quantity: parsedStock,
            reason: "stock inicial",
          });
        }
        createdIds.push(draftId);
        createdKeys.push(undefined);
      }

      // Receita e complementos. "Sei" = por unidade; "não sei" = o que se gasta por leva (pré-preenche a leva).
      // Insumos/complementos só de alguns sabores respeitam o que foi escolhido.
      const saborCount = createdIds.length;
      for (const [idx, pid] of createdIds.entries()) {
        const key = createdKeys[idx];
        if (mode !== "revenda") {
          const items = recipeToItems(compose.recipe, {
            perLeva: mode === "faco_nao_sei",
            saborKey: key,
            saborCount,
          });
          if (items.length > 0) {
            await relationsRepo.setRecipe(pid, items);
            if (mode === "faco_sei") {
              const cost = await inventoryRepo.estimateUnitCost(pid);
              if (cost && cost > 0)
                await productRepo.update(pid, { costPrice: cost });
            }
          }
          const addonIds = compose.addonIds.filter((a) => {
            const sel = compose.addonScope[a];
            return !sel || !key || saborCount < 2 || sel.includes(key);
          });
          if (addonIds.length > 0) await relationsRepo.setAddons(pid, addonIds);
        }
      }

      // Limpa já: a tela fica viva na pilha desta tab e não pode ficar "a guardar".
      setSaving(false);
      setName("");
      setSalePrice("");
      setInitialStock("");
      setPhotoUri(null);
      setOptions(DEFAULT_PRODUCT_OPTIONS);
      setHasVariants(false);
      setVariants([newVariant(), newVariant()]);
      setPackCount("");
      setLooseCount("");
      setCompose(EMPTY_COMPOSE);
      setMode("revenda");
      setQuick(true);
      setStep(0);
      if (returnTo) leaveToCaller(returnTo);
      else leaveToCaller();
    } catch (err) {
      console.error(err);
      Alert.alert(
        "Erro",
        "Não foi possível guardar o produto. Tenta novamente.",
      );
      setSaving(false);
    }
  }

  // ---------- Cadastro rápido: uma pergunta por ecrã ----------
  type QStep = "modo" | "nome" | "custo" | "preco" | "receita" | "stock";
  const qSteps: QStep[] =
    mode === "revenda"
      ? ["modo", "nome", "custo", "preco", "stock"]
      : mode === "faco_sei"
        ? ["modo", "nome", "preco", "receita", "stock"]
        : ["modo", "nome", "preco", "receita"];
  const cur: QStep = qSteps[Math.min(step, qSteps.length - 1)];
  const isLast = step >= qSteps.length - 1;
  const stepOk =
    cur === "nome"
      ? name.trim().length > 0 && !nameError
      : cur === "preco"
        ? parsedSalePrice > 0
        : true;
  const unitWord = unit === "unidade" ? "unidade" : unit;

  function qNext() {
    if (!stepOk || saving) return;
    if (isLast) handleSave();
    else setStep(step + 1);
  }
  function qBack() {
    if (step > 0) setStep(step - 1);
    else leaveToCaller(returnTo);
  }

  if (quick) {
    const costStr = options.purchaseCost;
    return (
      <View style={{ flex: 1 }}>
        <SafeAreaView style={styles.safeArea} edges={["top", "left", "right"]}>
          <KeyboardAvoidingView
            style={styles.container}
            behavior="padding"
            keyboardVerticalOffset={0}
          >
            {/* Barra de progresso, como nos stories */}
            <View style={styles.qProgress}>
              {qSteps.map((_, i) => (
                <View
                  key={i}
                  style={[styles.qSeg, i <= step && styles.qSegOn]}
                />
              ))}
            </View>
            <View style={styles.qTop}>
              <Pressable style={styles.backBtn} onPress={qBack} hitSlop={8}>
                <ChevronLeft size={22} color={theme.colors.onBackground} />
              </Pressable>
              <Text style={styles.qCount}>
                {step + 1} de {qSteps.length}
              </Text>
            </View>

            <ScrollView
              contentContainerStyle={[
                styles.scrollContent,
                { paddingBottom: 140 + insets.bottom },
              ]}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              {cur === "modo" && (
                <View>
                  <Text style={styles.qTitle}>Como arranjas este produto?</Text>
                  <ProductModeCards value={mode} onChange={selectMode} />
                </View>
              )}

              {cur === "nome" && (
                <View>
                  <View style={styles.photoSection}>
                    <ProductPhotoPicker
                      productId={draftId}
                      photoUri={photoUri}
                      onChange={setPhotoUri}
                    />
                    <Text style={styles.photoHint}>Foto (opcional)</Text>
                  </View>
                  <Text style={styles.qTitle}>Como se chama?</Text>
                  <TextInput
                    key="q-name"
                    style={[styles.qInput, nameError && styles.inputError]}
                    placeholder="Ex.: Fuba de Bombó"
                    placeholderTextColor={theme.colors.placeholder}
                    value={name}
                    onChangeText={setName}
                    autoFocus
                    returnKeyType="next"
                    onSubmitEditing={qNext}
                  />
                  {nameError && (
                    <Text style={styles.errorText}>
                      O nome deve começar com letras e não pode ter só números.
                    </Text>
                  )}
                  {!nameError && existingNames[normName(name)] && (
                    <Text style={styles.warnText}>
                      Já tens "{existingNames[normName(name)]}". Se é outra
                      variedade, toca em "Mais opções" e liga "Variedades".
                    </Text>
                  )}
                </View>
              )}

              {cur === "custo" && (
                <View>
                  <Text
                    style={styles.qTitle}
                  >{`Quanto pagaste por cada ${unitWord}?`}</Text>
                  <Text style={styles.qSub}>
                    Serve para calcular o teu lucro. Podes deixar vazio e
                    preencher depois.
                  </Text>
                  <View style={styles.qAffix}>
                    <Text style={styles.qAffixText}>Kz</Text>
                    <TextInput
                      key="q-cost"
                      style={styles.qAffixInput}
                      placeholder="Ex.: 150"
                      placeholderTextColor={theme.colors.placeholder}
                      keyboardType="number-pad"
                      value={costStr ? formatNumberWithDots(costStr) : ""}
                      onChangeText={(t) =>
                        setOptions({
                          ...options,
                          purchaseCost: t.replace(/[^0-9]/g, "").slice(0, 7),
                        })
                      }
                      autoFocus
                    />
                  </View>
                </View>
              )}

              {cur === "preco" && (
                <View>
                  <Text
                    style={styles.qTitle}
                  >{`Quanto vendes cada ${unitWord}?`}</Text>
                  <View style={styles.qAffix}>
                    <Text style={styles.qAffixText}>Kz</Text>
                    <TextInput
                      key="q-price"
                      style={styles.qAffixInput}
                      placeholder="Ex.: 200"
                      placeholderTextColor={theme.colors.placeholder}
                      keyboardType="number-pad"
                      value={salePrice}
                      onChangeText={handlePriceChange}
                      autoFocus
                    />
                  </View>
                  <PriceAdvice
                    cost={singleCost}
                    price={parsedSalePrice}
                    onUse={(p) => setSalePrice(formatNumberWithDots(String(p)))}
                  />
                </View>
              )}

              {cur === "receita" && (
                <View>
                  <Text style={styles.qTitle}>
                    {mode === "faco_sei"
                      ? "O que leva para fazer?"
                      : "O que gastas numa leva?"}
                  </Text>
                  <VariantTermProvider categoryName={catName}>
                    <ProductComposeCard
                      value={compose}
                      onChange={setCompose}
                      recipeMode={mode === "faco_sei" ? "sei" : "leva"}
                      unitLabel={unit === "unidade" ? "unidades" : unit}
                      sabores={[]}
                      onUnitCost={setRecipeUnit}
                    />
                  </VariantTermProvider>
                </View>
              )}

              {cur === "stock" && (
                <View>
                  <Text style={styles.qTitle}>
                    {mode === "faco_sei"
                      ? "Quantos já tens feitos?"
                      : "Quantos tens agora?"}
                  </Text>
                  <Text style={styles.qSub}>Pode ser 0.</Text>
                  <TextInput
                    key="q-stock"
                    style={styles.qInput}
                    placeholder="Ex.: 20"
                    placeholderTextColor={theme.colors.placeholder}
                    keyboardType="number-pad"
                    value={initialStock}
                    onChangeText={handleStockChange}
                    autoFocus
                  />
                </View>
              )}

              {cur !== "modo" && (
                <Pressable style={styles.qMore} onPress={() => setQuick(false)}>
                  <SlidersHorizontal size={16} color={theme.colors.primary} />
                  <Text style={styles.qMoreText}>
                    Mais opções (categoria, embalagem, variedades…)
                  </Text>
                </Pressable>
              )}
            </ScrollView>

            <View style={[styles.footer]}>
              <Pressable
                style={({ pressed }) => [
                  styles.saveBtn,
                  !stepOk && styles.saveBtnDisabled,
                  pressed && stepOk && styles.saveBtnPressed,
                ]}
                onPress={qNext}
                disabled={!stepOk || saving}
              >
                {saving ? (
                  <ActivityIndicator
                    color={theme.colors.onPrimary}
                    size="small"
                  />
                ) : (
                  <>
                    <Text
                      style={[
                        styles.saveBtnText,
                        !stepOk && styles.saveBtnTextDisabled,
                      ]}
                    >
                      {isLast ? "Guardar produto" : "Continuar"}
                    </Text>
                    {isLast && stepOk && (
                      <Check size={20} color={theme.colors.onPrimary} />
                    )}
                  </>
                )}
              </Pressable>
            </View>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <SafeAreaView style={styles.safeArea} edges={["top", "left", "right"]}>
        <KeyboardAvoidingView
          style={styles.container}
          behavior="padding"
          keyboardVerticalOffset={0}
        >
          {/* Header */}
          <ScreenHeader
            title="Novo Produto"
            onBack={() => leaveToCaller(returnTo)}
          />

          <ScrollView
            contentContainerStyle={[
              styles.scrollContent,
              { paddingBottom: 110 + insets.bottom },
            ]}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            automaticallyAdjustKeyboardInsets={true}
          >
            {/* Photo Picker */}
            <View style={styles.photoSection}>
              <ProductPhotoPicker
                productId={draftId}
                photoUri={photoUri}
                onChange={setPhotoUri}
              />
              <Text style={styles.photoHint}>
                Adiciona uma foto para identificar fácil no mercado
              </Text>
            </View>

            {/* Identificação */}
            <View style={styles.cardSection}>
              <View style={styles.cardHeader}>
                <Tag size={18} color={theme.colors.primary} />
                <Text style={styles.cardTitle}>Identificação</Text>
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.label}>
                  Nome do produto <Text style={styles.required}>*</Text>
                </Text>
                <TextInput
                  style={[styles.input, nameError && styles.inputError]}
                  placeholder="Ex: Fuba de Bombó"
                  placeholderTextColor={theme.colors.placeholder}
                  value={name}
                  onChangeText={setName}
                  autoFocus
                />
                {nameError && (
                  <Text style={styles.errorText}>
                    O nome deve começar com caracteres válidos e não pode conter
                    apenas números.
                  </Text>
                )}
                {!nameError && existingNames[normName(name)] && (
                  <Text style={styles.warnText}>
                    Já tens "{existingNames[normName(name)]}". Se é outro sabor,
                    cor ou tamanho, liga "Variedades" em baixo. Se é outro
                    fornecedor ou preço, acrescenta ao nome (ex: 25 kg).
                  </Text>
                )}
              </View>

              <View style={styles.inputGroupNoMargin}>
                <Text style={styles.label}>Categoria</Text>
                <CategoryPicker
                  categoryId={categoryId}
                  onChange={setCategoryId}
                />
              </View>
            </View>

            {/* Unidade */}
            <View style={styles.cardSection}>
              <View style={styles.cardHeader}>
                <Layers size={18} color={theme.colors.primary} />
                <Text style={styles.cardTitle}>Medida e Formato</Text>
              </View>

              <View style={styles.inputGroupNoMargin}>
                <Text style={styles.label}>
                  Como vendes este produto?{" "}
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
                          pressed && styles.pressedState,
                        ]}
                        onPress={() => setUnit(u.value)}
                      >
                        <Text
                          style={[
                            styles.unitChipText,
                            isActive && styles.unitChipTextActive,
                          ]}
                        >
                          {u.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            </View>

            <ProductModeCards value={mode} onChange={selectMode} />

            {mode === "revenda" && (
              <PurchaseUnitCard
                value={options}
                onChange={setOptions}
                hideFactorCost={familyMode}
                unitLabel={unit === "unidade" ? "unidades" : unit}
                unitSingular={unit === "pacote" ? "pacote" : unit}
              />
            )}

            {!isInsumo && (
              <View style={styles.cardSection}>
                <View style={styles.switchLine}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cardTitle}>{`Tem ${term.many}?`}</Text>
                    <Text
                      style={styles.photoHint}
                    >{`${term.family}: cada ${term.one} vende-se e conta o stock à parte. Tudo num só produto.`}</Text>
                  </View>
                  <Switch value={hasVariants} onValueChange={setHasVariants} />
                </View>
                {hasVariants && (
                  <View style={{ marginTop: 12 }}>
                    <Text
                      style={styles.photoHint}
                    >{`O nome lá em cima é o produto (ex: ${term.family}). Aqui escreves ${term.um}, o preço e a quantidade.`}</Text>
                    <VariantTermProvider categoryName={catName}>
                      <VariantsEditor
                        value={variants}
                        onChange={setVariants}
                        showInitialStock={options.trackStock}
                        defaultPrice={salePrice}
                        packLabel={
                          packMode
                            ? options.purchaseLabel.trim() || "embalagem"
                            : undefined
                        }
                        defaultFactor={options.purchaseFactor}
                        costOf={variantCost}
                        costLabel={
                          mode === "revenda"
                            ? packMode
                              ? options.purchaseLabel.trim() || "embalagem"
                              : unit === "unidade"
                                ? "unidade"
                                : unit
                            : undefined
                        }
                      />
                    </VariantTermProvider>
                  </View>
                )}
              </View>
            )}

            {mode !== "revenda" && (
              <VariantTermProvider categoryName={catName}>
                <ProductComposeCard
                  value={compose}
                  onChange={setCompose}
                  recipeMode={mode === "faco_sei" ? "sei" : "leva"}
                  unitLabel={unit === "unidade" ? "unidades" : unit}
                  sabores={
                    familyMode
                      ? validVariants.map((v) => ({
                          key: v.key,
                          name: v.name.trim(),
                        }))
                      : []
                  }
                  onUnitCost={setRecipeUnit}
                />
              </VariantTermProvider>
            )}

            {/* Preço com Formatação de Milhar */}
            {!isInsumo && !familyMode && (
              <View style={styles.cardSection}>
                <View style={styles.cardHeader}>
                  <Text style={styles.cardCurrencySymbol}>Kz</Text>
                  <Text style={styles.cardTitle}>
                    Preço (Máx: 1.000.000 Kz)
                  </Text>
                </View>

                <PriceAdvice
                  cost={singleCost}
                  price={parsedSalePrice}
                  onUse={(p) => setSalePrice(formatNumberWithDots(String(p)))}
                />
                <View style={[styles.priceRowContainer, { marginTop: 10 }]}>
                  <View style={[styles.inputGroup, styles.priceFlex]}>
                    <Text style={styles.label}>
                      {getPriceLabel(unit)}{" "}
                      {options.kind === "venda" && (
                        <Text style={styles.required}>*</Text>
                      )}
                    </Text>
                    <View style={styles.affixInputWrapper}>
                      <Text style={styles.affixText}>Kz</Text>
                      <TextInput
                        style={styles.affixInput}
                        placeholder="0"
                        placeholderTextColor={theme.colors.placeholder}
                        keyboardType="number-pad"
                        value={salePrice}
                        onChangeText={handlePriceChange}
                      />
                    </View>
                  </View>
                </View>
              </View>
            )}

            {/* Stock Inicial */}
            {options.trackStock && !familyMode && (
              <View style={styles.cardSection}>
                <View style={styles.cardHeader}>
                  <Package size={18} color={theme.colors.primary} />
                  <Text style={styles.cardTitle}>
                    Stock Inicial (Máx: 1.000.000)
                  </Text>
                </View>

                <View style={styles.inputGroupNoMargin}>
                  <Text style={styles.label}>
                    {packMode
                      ? `Quantos ${options.purchaseLabel.trim() || "pacotes"} fechados tens agora?`
                      : mode === "faco_sei"
                        ? "Quantos já tens feitos? (pode ser 0)"
                        : "Quantidade disponível"}{" "}
                    <Text style={styles.photoHint}>(opcional)</Text>
                  </Text>
                  {packMode ? (
                    <>
                      <TextInput
                        style={styles.input}
                        placeholder="0"
                        placeholderTextColor={theme.colors.placeholder}
                        keyboardType="decimal-pad"
                        value={packCount}
                        onChangeText={(t) =>
                          setPackCount(t.replace(/[^0-9.,]/g, ""))
                        }
                      />
                      <Text style={[styles.label, { marginTop: 12 }]}>
                        + unidades soltas <Text style={styles.required}>*</Text>
                      </Text>
                      <TextInput
                        style={styles.input}
                        placeholder="0"
                        placeholderTextColor={theme.colors.placeholder}
                        keyboardType="number-pad"
                        value={looseCount}
                        onChangeText={(t) =>
                          setLooseCount(t.replace(/[^0-9]/g, ""))
                        }
                      />
                      {parsedStock > 0 && (
                        <Text style={styles.photoHint}>
                          = {parsedStock} unidades para vender
                          {packNum > 0 && looseNum > 0
                            ? ` (${packNum} ${options.purchaseLabel.trim() || "pacote"} fechada${packNum === 1 ? "" : "s"} + ${looseNum} soltas)`
                            : ""}
                        </Text>
                      )}
                    </>
                  ) : (
                    <TextInput
                      style={styles.input}
                      placeholder="0"
                      placeholderTextColor={theme.colors.placeholder}
                      keyboardType="number-pad"
                      value={initialStock}
                      onChangeText={handleStockChange}
                    />
                  )}
                </View>
              </View>
            )}
          </ScrollView>

          {/* Footer */}
          <View style={[styles.footer]}>
            <Pressable
              style={({ pressed }) => [
                styles.saveBtn,
                !canSave && styles.saveBtnDisabled,
                pressed && canSave && styles.saveBtnPressed,
              ]}
              onPress={handleSave}
              disabled={!canSave || saving}
            >
              {saving ? (
                <ActivityIndicator
                  color={theme.colors.onPrimary}
                  size="small"
                />
              ) : (
                <>
                  <Text
                    style={[
                      styles.saveBtnText,
                      !canSave && styles.saveBtnTextDisabled,
                    ]}
                  >
                    Guardar Produto
                  </Text>
                  {canSave && (
                    <Check size={20} color={theme.colors.onPrimary} />
                  )}
                </>
              )}
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  switchLine: { flexDirection: "row", alignItems: "center", gap: 12 },
  qProgress: {
    flexDirection: "row",
    gap: 4,
    paddingHorizontal: 20,
    paddingTop: 12,
  },
  qSeg: {
    flex: 1,
    height: 4,
    borderRadius: 2,
    backgroundColor: theme.colors.surfaceContainerHigh,
  },
  qSegOn: { backgroundColor: theme.colors.primary },
  qTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingTop: 12,
  },
  qCount: {
    fontSize: 13,
    color: theme.colors.onSurfaceVariant,
    fontWeight: "600",
  },
  qTitle: {
    fontSize: 24,
    fontWeight: "800",
    color: theme.colors.onBackground,
    marginBottom: 14,
    lineHeight: 30,
  },
  qSub: {
    fontSize: 14,
    color: theme.colors.onSurfaceVariant,
    marginBottom: 14,
    lineHeight: 20,
  },
  qInput: {
    fontSize: 22,
    fontWeight: "700",
    color: theme.colors.onBackground,
    backgroundColor: theme.colors.surfaceContainerLow,
    borderRadius: 16,
    paddingHorizontal: 16,
    height: 64,
    borderWidth: 1.5,
    borderColor: theme.colors.outlineVariant,
  },
  qAffix: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: theme.colors.surfaceContainerLow,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: theme.colors.outlineVariant,
    height: 64,
    paddingHorizontal: 16,
  },
  qAffixText: {
    fontSize: 18,
    fontWeight: "700",
    color: theme.colors.onSurfaceVariant,
    marginRight: 8,
  },
  qAffixInput: {
    flex: 1,
    fontSize: 24,
    fontWeight: "800",
    color: theme.colors.onBackground,
    paddingVertical: 0,
  },
  qMore: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginTop: 28,
    padding: 12,
  },
  qMoreText: { fontSize: 13, fontWeight: "600", color: theme.colors.primary },
  safeArea: { flex: 1, backgroundColor: theme.colors.background },
  container: { flex: 1, backgroundColor: theme.colors.background },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.outlineVariant,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: theme.rounded.full,
    backgroundColor: theme.colors.surfaceContainerLow,
    justifyContent: "center",
    alignItems: "center",
  },
  headerTitle: {
    ...theme.typography.headlineMd,
    color: theme.colors.onBackground,
    fontSize: 18,
    fontWeight: "700",
  },
  scrollContent: { paddingHorizontal: 20, paddingTop: 16 },
  photoSection: { alignItems: "center", marginBottom: 20 },
  photoHint: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
    fontSize: 13,
    marginTop: 8,
    textAlign: "center",
  },
  cardSection: {
    backgroundColor: theme.colors.surfaceContainerLowest,
    borderRadius: theme.rounded.md,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 14,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.surfaceContainerLow,
  },
  cardTitle: {
    ...theme.typography.labelBold,
    color: theme.colors.onBackground,
    fontSize: 14,
  },
  cardCurrencySymbol: {
    ...theme.typography.labelBold,
    color: theme.colors.primary,
    fontSize: 14,
    fontWeight: "800",
  },
  inputGroup: { marginBottom: 16 },
  inputGroupNoMargin: { marginBottom: 0 },
  label: {
    ...theme.typography.labelBold,
    color: theme.colors.onBackground,
    fontSize: 13,
    marginBottom: 8,
  },
  required: { color: theme.colors.error },
  input: {
    ...theme.typography.bodyLg,
    color: theme.colors.onBackground,
    backgroundColor: theme.colors.surfaceContainerLow,
    borderRadius: theme.rounded.default,
    paddingHorizontal: 14,
    height: 48,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
    fontSize: 15,
  },
  inputError: { borderColor: theme.colors.error },
  priceRowContainer: { flexDirection: "row", gap: 12 },
  priceFlex: { flex: 1, marginBottom: 0 },
  affixInputWrapper: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: theme.colors.surfaceContainerLow,
    borderRadius: theme.rounded.default,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
    height: 48,
    paddingHorizontal: 12,
  },
  affixText: {
    ...theme.typography.labelBold,
    color: theme.colors.onSurfaceVariant,
    fontSize: 14,
    marginRight: 6,
  },
  affixInput: {
    flex: 1,
    ...theme.typography.bodyLg,
    color: theme.colors.onBackground,
    fontSize: 15,
    paddingVertical: 0,
  },
  unitRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 8,
  },
  unitChip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: theme.rounded.full,
    backgroundColor: theme.colors.surfaceContainerLow,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
  },
  unitChipActive: {
    backgroundColor: theme.colors.primaryContainer,
    borderColor: theme.colors.primary,
  },
  unitChipText: {
    ...theme.typography.labelBold,
    color: theme.colors.onSurfaceVariant,
    fontSize: 13,
  },
  unitChipTextActive: { color: theme.colors.onPrimaryContainer },
  footer: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: theme.colors.surfaceContainerLowest,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: theme.colors.outlineVariant,
  },
  saveBtn: {
    height: 52,
    backgroundColor: theme.colors.primary,
    borderRadius: theme.rounded.full,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
  },
  saveBtnDisabled: { backgroundColor: theme.colors.surfaceContainerHigh },
  saveBtnPressed: { opacity: 0.85 },
  saveBtnText: {
    ...theme.typography.mobileAction,
    color: theme.colors.onPrimary,
    fontSize: 15,
  },
  saveBtnTextDisabled: { color: theme.colors.outline },
  errorText: { color: theme.colors.error, fontSize: 12, marginTop: 4 },
  warnText: { color: "#B26A00", fontSize: 12, marginTop: 6, lineHeight: 17 },
  pressedState: { opacity: 0.75 },
});
