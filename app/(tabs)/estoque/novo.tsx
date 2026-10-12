import { theme } from '@/src/constants/theme';
import { randomUUID } from 'expo-crypto';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, Check, Layers, Package, Tag } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { CategoryPicker } from '@/src/components/CategoryPicker';
import { DismissKeyboardView } from '@/src/components/DismissKeyboardView';
import { ProductPhotoPicker } from '@/src/components/ProductPhotoPicker';
import { getPriceLabel } from '@/src/constants/unit-labels';
import { db } from '@/src/db/client';
import { InventoryRepository } from '@/src/repositories/inventory.repository';
import { ProductRepository } from '@/src/repositories/product.repository';
import { isValidProductName } from '@/src/utils/validation';

const productRepo = new ProductRepository(db);
const inventoryRepo = new InventoryRepository(db);

const UNITS = [
  { value: 'unidade', label: 'Unidade' },
  { value: 'kg', label: 'Kg' },
  { value: 'litro', label: 'Litro' },
  { value: 'pacote', label: 'Pacote/Saco' },
] as const;

export default function NovoProduto() {
  const insets = useSafeAreaInsets();
  const { prefillName, catId, returnTo } = useLocalSearchParams<{
    prefillName?: string;
    catId?: string;
    returnTo?: string;
  }>();

  const [name, setName] = useState('');
  const [unit, setUnit] = useState<(typeof UNITS)[number]['value']>('unidade');
  const [salePrice, setSalePrice] = useState('');
  const [costPrice, setCostPrice] = useState('');
  const [initialStock, setInitialStock] = useState('');
  const [saving, setSaving] = useState(false);
  const [draftId, setDraftId] = useState(() => randomUUID());
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [categoryId, setCategoryId] = useState<string | null>(null);

  // Sanitização para parsing numérico com suporte a vírgula
  const parseNumericInput = (val: string): number => {
    if (!val) return 0;
    const sanitized = val.replace(',', '.').trim();
    const parsed = parseFloat(sanitized);
    return isNaN(parsed) ? 0 : parsed;
  };

  const parsedSalePrice = parseNumericInput(salePrice);
  const parsedCostPrice = parseNumericInput(costPrice);
  const parsedStock = parseNumericInput(initialStock);

  const nameError = name.trim().length > 0 && !isValidProductName(name);
  const canSave =
    name.trim().length > 0 &&
    !nameError &&
    parsedSalePrice > 0 &&
    parsedStock > 0;

  useFocusEffect(
    useCallback(() => {
      setName(prefillName ?? '');
      setCategoryId(catId ?? null);
      setUnit('unidade');
      setSalePrice('');
      setCostPrice('');
      setInitialStock('');
      setPhotoUri(null);
      setDraftId(randomUUID());
    }, [prefillName, catId])
  );

  async function handleSave() {
    if (!canSave || saving) return;
    setSaving(true);

    try {
      await productRepo.createWithId(draftId, {
        name: name.trim(),
        unit,
        salePrice: parsedSalePrice,
        costPrice: parsedCostPrice > 0 ? parsedCostPrice : undefined,
        photoUri,
        categoryId,
      });

      if (parsedStock > 0) {
        await inventoryRepo.addMovement({
          productId: draftId,
          type: 'entrada',
          quantity: parsedStock,
          reason: 'stock inicial',
        });
      }

      if (returnTo) {
        router.replace(returnTo as any);
      } else {
        router.back();
      }
    } catch (err) {
      console.error(err);
      Alert.alert('Erro', 'Não foi possível guardar o produto. Tenta novamente.');
      setSaving(false);
    }
  }

  return (
    <DismissKeyboardView>
      <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
        <KeyboardAvoidingView
          style={styles.container}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 20}
        >
          {/* 1. Barra Superior / Header */}
          <View style={styles.header}>
            <Pressable
              style={({ pressed }) => [styles.backBtn, pressed && styles.pressedState]}
              onPress={() => {
                if (returnTo) {
                  router.replace(returnTo as any);
                } else {
                  router.back();
                }
              }}
              hitSlop={12}
            >
              <ArrowLeft size={22} color={theme.colors.onBackground} />
            </Pressable>
            <Text style={styles.headerTitle}>Novo Produto</Text>
            <View style={{ width: 40 }} />
          </View>

          <ScrollView
            contentContainerStyle={[
              styles.scrollContent,
              { paddingBottom: 110 + insets.bottom },
            ]}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            automaticallyAdjustKeyboardInsets={true}
          >
            {/* 2. Photo Picker Customizado */}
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

            {/* 3. Card 1: Identificação do Produto */}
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
                  placeholderTextColor={theme.colors.outline}
                  value={name}
                  onChangeText={setName}
                  autoFocus
                />
                {nameError && (
                  <Text style={styles.errorText}>
                    O nome do produto não pode conter apenas números
                  </Text>
                )}
              </View>

              <View style={styles.inputGroupNoMargin}>
                <Text style={styles.label}>Categoria</Text>
                <CategoryPicker categoryId={categoryId} onChange={setCategoryId} />
              </View>
            </View>

            {/* 4. Card 2: Unidade de Medida */}
            <View style={styles.cardSection}>
              <View style={styles.cardHeader}>
                <Layers size={18} color={theme.colors.primary} />
                <Text style={styles.cardTitle}>Medida e Formato</Text>
              </View>

              <View style={styles.inputGroupNoMargin}>
                <Text style={styles.label}>
                  Como vendes este produto? <Text style={styles.required}>*</Text>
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

            {/* 5. Card 3: Preços e Custo */}
            <View style={styles.cardSection}>
              <View style={styles.cardHeader}>
                <Text style={styles.cardCurrencySymbol}>Kz</Text>
                <Text style={styles.cardTitle}>Preço</Text>
              </View>

              <View style={styles.priceRowContainer}>
                {/* Preço de Venda */}
                <View style={[styles.inputGroup, styles.priceFlex]}>
                  <Text style={styles.label}>
                    {getPriceLabel(unit)} <Text style={styles.required}>*</Text>
                  </Text>
                  <View style={styles.affixInputWrapper}>
                    <Text style={styles.affixText}>Kz</Text>
                    <TextInput
                      style={styles.affixInput}
                      placeholder="0"
                      placeholderTextColor={theme.colors.outline}
                      keyboardType="decimal-pad"
                      value={salePrice}
                      onChangeText={setSalePrice}
                    />
                  </View>
                </View>

                {/* Preço de Custo (Opcional) */}
                {/* <View style={[styles.inputGroup, styles.priceFlex]}>
                  <Text style={styles.label}>Preço de Custo</Text>
                  <View style={styles.affixInputWrapper}>
                    <Text style={styles.affixText}>Kz</Text>
                    <TextInput
                      style={styles.affixInput}
                      placeholder="Opcional"
                      placeholderTextColor={theme.colors.outline}
                      keyboardType="decimal-pad"
                      value={costPrice}
                      onChangeText={setCostPrice}
                    />
                  </View>
                </View> */}
              </View>
            </View>

            {/* 6. Card 4: Quantidade em Stock */}
            <View style={styles.cardSection}>
              <View style={styles.cardHeader}>
                <Package size={18} color={theme.colors.primary} />
                <Text style={styles.cardTitle}>Stock Inicial</Text>
              </View>

              <View style={styles.inputGroupNoMargin}>
                <Text style={styles.label}>
                  Quantidade disponível <Text style={styles.required}>*</Text>
                </Text>
                <TextInput
                  style={styles.input}
                  placeholder="0"
                  placeholderTextColor={theme.colors.outline}
                  keyboardType="number-pad"
                  value={initialStock}
                  onChangeText={setInitialStock}
                />
              </View>
            </View>
          </ScrollView>

          {/* 7. Footer com Safe Area e Botão de Ação */}
          <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) }]}>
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
                <ActivityIndicator color={theme.colors.onPrimary} size="small" />
              ) : (
                <>
                  <Text style={[styles.saveBtnText, !canSave && styles.saveBtnTextDisabled]}>
                    Guardar Produto
                  </Text>
                  {canSave && <Check size={20} color={theme.colors.onPrimary} />}
                </>
              )}
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </DismissKeyboardView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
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
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: {
    ...theme.typography.headlineMd,
    color: theme.colors.onBackground,
    fontSize: 18,
    fontWeight: '700',
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 16,
  },
  photoSection: {
    alignItems: 'center',
    marginBottom: 20,
  },
  photoHint: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
    fontSize: 13,
    marginTop: 8,
    textAlign: 'center',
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
    flexDirection: 'row',
    alignItems: 'center',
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
    fontWeight: '800',
  },
  inputGroup: {
    marginBottom: 16,
  },
  inputGroupNoMargin: {
    marginBottom: 0,
  },
  label: {
    ...theme.typography.labelBold,
    color: theme.colors.onBackground,
    fontSize: 13,
    marginBottom: 8,
  },
  required: {
    color: theme.colors.error,
  },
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
  inputError: {
    borderColor: theme.colors.error,
  },
  priceRowContainer: {
    flexDirection: 'row',
    gap: 12,
  },
  priceFlex: {
    flex: 1,
    marginBottom: 0,
  },
  affixInputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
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
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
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
  unitChipTextActive: {
    color: theme.colors.onPrimaryContainer,
  },
  footer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: theme.colors.surfaceContainerLowest,
    paddingHorizontal: 20,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: theme.colors.outlineVariant,
  },
  saveBtn: {
    height: 52,
    backgroundColor: theme.colors.primary,
    borderRadius: theme.rounded.full,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
  },
  saveBtnDisabled: {
    backgroundColor: theme.colors.surfaceContainerHigh,
  },
  saveBtnPressed: {
    opacity: 0.85,
  },
  saveBtnText: {
    ...theme.typography.mobileAction,
    color: theme.colors.onPrimary,
    fontSize: 15,
  },
  saveBtnTextDisabled: {
    color: theme.colors.outline,
  },
  errorText: {
    color: theme.colors.error,
    fontSize: 12,
    marginTop: 4,
  },
  pressedState: {
    opacity: 0.75,
  },
});