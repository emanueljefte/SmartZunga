import { theme } from '@/src/constants/theme';
import { randomUUID } from 'expo-crypto';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, Check } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  PressableStateCallbackType,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  ViewStyle,
} from 'react-native';

import { CategoryPicker } from '@/src/components/CategoryPicker';
import { DismissKeyboardView } from '@/src/components/DismissKeyboardView';
import { ProductPhotoPicker } from '@/src/components/ProductPhotoPicker';
import { getPriceLabel, getUnitSuffix } from '@/src/constants/unit-labels';
import { db } from '@/src/db/client';
import { InventoryRepository } from '@/src/repositories/inventory.repository';
import { ProductRepository } from '@/src/repositories/product.repository';

const productRepo = new ProductRepository(db)
const inventoryRepo = new InventoryRepository(db)

const UNITS = [
  { value: 'unidade', label: 'Unidade' },
  { value: 'kg', label: 'Kg' },
  { value: 'litro', label: 'Litro' },
  { value: 'pacote', label: 'Pacote/Saco' },
] as const;

export default function NovoProduto() {
  const { prefillName, returnTo } = useLocalSearchParams<{ prefillName?: string; returnTo?: string }>();
  const [name, setName] = useState('');
  const [unit, setUnit] = useState<(typeof UNITS)[number]['value']>('unidade');
  const [salePrice, setSalePrice] = useState('');
  const [costPrice, setCostPrice] = useState('');
  const [initialStock, setInitialStock] = useState('');
  const [saving, setSaving] = useState(false);
  const [draftId, setDraftId] = useState(() => randomUUID());
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [purchaseUnit, setPurchaseUnit] = useState<'unidade' | 'kg' | 'litro' | 'pacote' | null>(null);

  const usesDifferentPurchaseUnit = purchaseUnit !== null && purchaseUnit !== unit;

  const canSave = name.trim().length > 0 && Number(salePrice) > 0;

  useFocusEffect(
    useCallback(() => {
      setName(prefillName ?? '');
      setUnit('unidade');
      setSalePrice('');
      setCostPrice('');
      setInitialStock('');
      setPhotoUri(null);
      setDraftId(randomUUID());
    }, [prefillName])
  );

  async function handleSave() {
    if (!canSave || saving) return;
    setSaving(true);

    try {
      await productRepo.createWithId(draftId, {
        name: name.trim(),
        unit,
        salePrice: Number(salePrice),
        costPrice: Number(costPrice) > 0 ? Number(costPrice) : undefined,
        photoUri,
        categoryId
      });

      const stock = Number(initialStock);
      if (stock > 0) {
        await inventoryRepo.addMovement({
          productId: draftId,
          type: 'entrada',
          quantity: stock,
          reason: 'stock inicial',
        });
      }

      if (returnTo) {
        router.replace(returnTo as any);
      } else {
        router.back();
      }
    } catch (err) {
      console.log(err);

      Alert.alert('Erro', 'Não foi possível guardar o produto.');
      setSaving(false);
    }
  }

  return (
    <DismissKeyboardView>
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {/* 1. Barra Superior / Header */}
        <View style={styles.header}>
          <Pressable style={styles.backBtn} onPress={() => {
            if (returnTo) {
              router.replace(returnTo as any);
            } else {
              router.back();
            }
          }} hitSlop={12}>
            <ArrowLeft size={22} color={theme.colors.onBackground} />
          </Pressable>
          <Text style={styles.headerTitle}>Novo Produto</Text>
          <View style={{ width: 40 }} />
        </View>

        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* 2. Photo Picker Customizado */}
          <View style={styles.photoSection}>
            <ProductPhotoPicker productId={draftId} photoUri={photoUri} onChange={setPhotoUri} />
            <Text style={styles.photoHint}>Adiciona uma foto para identificar fácil no mercado</Text>
          </View>

          {/* 3. Nome do Produto */}
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Nome do produto</Text>
            <TextInput
              style={styles.input}
              placeholder="Ex: Fubá de Bombó (1kg)"
              placeholderTextColor={theme.colors.outline}
              value={name}
              onChangeText={setName}
              autoFocus
            />
          </View>

          <Text style={styles.label}>Categoria (opcional)</Text>
          <CategoryPicker categoryId={categoryId} onChange={setCategoryId} />

          {/* 4. Seleção de Unidade de Medida */}
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Como vendes este produto?</Text>
            <View style={styles.unitRow}>
              {UNITS.map((u) => {
                const isActive = unit === u.value;
                return (
                  <Pressable
                    key={u.value}
                    style={[styles.unitChip, isActive && styles.unitChipActive]}
                    onPress={() => setUnit(u.value)}
                  >
                    <Text style={[styles.unitChipText, isActive && styles.unitChipTextActive]}>
                      {u.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <Text style={styles.label}>Compras num formato diferente de como vendes?</Text>
          <View style={styles.unitRow}>
            <Pressable
              style={[styles.unitChip, purchaseUnit === null && styles.unitChipActive]}
              onPress={() => setPurchaseUnit(null)}
            >
              <Text style={[styles.unitChipText, purchaseUnit === null && styles.unitChipTextActive]}>Igual</Text>
            </Pressable>
            {UNITS.filter((u) => u.value !== unit).map((u) => (
              <Pressable
                key={u.value}
                style={[styles.unitChip, purchaseUnit === u.value && styles.unitChipActive]}
                onPress={() => setPurchaseUnit(u.value)}
              >
                <Text style={[styles.unitChipText, purchaseUnit === u.value && styles.unitChipTextActive]}>{u.label}</Text>
              </Pressable>
            ))}
          </View>

          {/* 5. Preços e Cálculo Rápido de Lucro */}
          <View style={styles.priceRow}>
            <View style={[styles.inputGroup, { flex: usesDifferentPurchaseUnit ? undefined : 1 }]}>
              <Text style={styles.label}>{getPriceLabel(unit)} (Kz)</Text>
              <TextInput
                style={styles.input}
                placeholder="0"
                placeholderTextColor={theme.colors.outline}
                keyboardType="numeric"
                value={salePrice}
                onChangeText={setSalePrice}
              />
            </View>

            {!usesDifferentPurchaseUnit && (
              <View style={[styles.inputGroup, { flex: 1 }]}>
                <Text style={styles.label}>{`Custo ${getPriceLabel(unit).toLowerCase()} (Kz) — opcional`}</Text>
                <TextInput style={styles.input} keyboardType="numeric" placeholder="Deixa em branco se não souberes ainda" placeholderTextColor={theme.colors.outline} value={costPrice} onChangeText={setCostPrice} />
                <Text style={styles.photoHint}>
                  Se compraste em quantidade grande (saco, caixa) e não sabes o preço exato por {getUnitSuffix(unit, 1)}, coloca uma estimativa — ajustamos quando registares a próxima compra.
                </Text>
              </View>
            )}
          </View>

          {/* 6. Stock Inicial */}
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Quantidade inicial no stock (opcional)</Text>
            <TextInput
              style={styles.input}
              placeholder="0"
              placeholderTextColor={theme.colors.outline}
              keyboardType="numeric"
              value={initialStock}
              onChangeText={setInitialStock}
            />
          </View>
        </ScrollView>

        {/* 7. Botão Fixado de Ação Principal (Fat-Finger Friendly - 56px) */}
        <View style={styles.footer}>
          <Pressable
            style={({ pressed }: PressableStateCallbackType): ViewStyle[] => [
              styles.saveBtn,
              !canSave && styles.saveBtnDisabled,
              pressed && canSave && styles.saveBtnPressed,
            ].filter(Boolean) as ViewStyle[]}
            onPress={handleSave}
            disabled={!canSave || saving}
          >
            <Text style={[styles.saveBtnText, !canSave && styles.saveBtnTextDisabled]}>
              {saving ? 'A guardar...' : 'Guardar Produto'}
            </Text>
            {canSave && !saving && <Check size={20} color={theme.colors.onPrimary} />}
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </DismissKeyboardView>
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
  scrollContent: {
    paddingHorizontal: theme.spacing.marginMobile,
    paddingTop: theme.spacing.stackLg,
    paddingBottom: 120,
  },
  photoSection: {
    alignItems: 'center',
    marginBottom: theme.spacing.stackLg,
  },
  photoHint: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
    fontSize: 13,
    marginTop: theme.spacing.stackSm,
    textAlign: 'center',
  },
  inputGroup: {
    marginBottom: theme.spacing.stackLg,
  },
  priceRow: {
    marginTop: 24,
    gap: theme.spacing.gutter,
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
    height: 52, // Excelente acessibilidade de toque
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
  },
  unitRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.stackSm,
  },
  unitChip: {
    paddingHorizontal: theme.spacing.stackLg,
    paddingVertical: 12,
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
  },
  unitChipTextActive: {
    color: theme.colors.onPrimaryContainer,
  },
  profitCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.surfaceContainerLow,
    padding: theme.spacing.stackMd,
    borderRadius: theme.rounded.default,
    marginBottom: theme.spacing.stackLg,
    gap: theme.spacing.stackSm,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
  },
  profitCardNegative: {
    borderColor: theme.colors.errorContainer,
  },
  profitText: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
  },
  profitAmount: {
    ...theme.typography.labelBold,
    color: theme.colors.primary,
  },
  footer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: theme.colors.surfaceContainerLowest,
    paddingHorizontal: theme.spacing.marginMobile,
    paddingVertical: theme.spacing.stackMd,
    borderTopWidth: 1,
    borderTopColor: theme.colors.outlineVariant,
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
  saveBtnPressed: {
    opacity: 0.9,
  },
  saveBtnText: {
    ...theme.typography.mobileAction,
    color: theme.colors.onPrimary,
  },
  saveBtnTextDisabled: {
    color: theme.colors.outline,
  },
  purchaseCalcCard: {
    backgroundColor: theme.colors.surfaceContainerLow,
    borderRadius: 14,
    padding: 16,
    marginTop: 12,
    gap: 4,
  },
  purchaseCalcTitle: {
    color: theme.colors.onSurface,
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 4,
  },
  purchaseCalcResult: {
    color: theme.colors.primary,
    fontSize: 14,
    fontWeight: '700',
    marginTop: 8,
  },
});