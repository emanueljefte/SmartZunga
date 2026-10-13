import { CategoryPicker } from '@/src/components/CategoryPicker';
import { DismissKeyboardView } from '@/src/components/DismissKeyboardView';
import { ProductPhotoPicker } from '@/src/components/ProductPhotoPicker';
import theme from '@/src/constants/theme';
import { getPriceLabel } from '@/src/constants/unit-labels';
import { db } from '@/src/db/client';
import { ProductRepository } from '@/src/repositories/product.repository';
import { isValidProductName } from '@/src/utils/validation';
import { router, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, Check } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import {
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
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const productRepo = new ProductRepository(db);
const MAX_VALUE = 1000000; // Teto de 1 Milhão Kz

const UNITS = [
  { value: 'unidade', label: 'Unidade' },
  { value: 'kg', label: 'Kg' },
  { value: 'litro', label: 'Litro' },
  { value: 'pacote', label: 'Pacote/Saco' },
] as const;

export default function EditarProduto() {
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();

  const [name, setName] = useState('');
  const [unit, setUnit] = useState<(typeof UNITS)[number]['value']>('unidade');
  const [salePrice, setSalePrice] = useState('');
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [categoryId, setCategoryId] = useState<string | null>(null);

  // Focus states para destacar inputs ao focar
  const [isNameFocused, setIsNameFocused] = useState(false);
  const [isPriceFocused, setIsPriceFocused] = useState(false);

  useEffect(() => {
    if (!id) return;

    productRepo.findById(id).then((p) => {
      if (!p) return;
      setName(p.name);
      setUnit(p.unit);
      
      // Formata o preço inicial carregado com pontos de milhar
      const initialPrice = p.salePrice ? p.salePrice.toLocaleString('pt-PT') : '';
      setSalePrice(initialPrice);
      
      setPhotoUri(p.photoUri ?? null);
      setCategoryId(p.categoryId ?? null);
    });
  }, [id]);

  /**
   * Garante que o nome do produto comece obrigatoriamente com uma letra/caractere alfabético.
   * Se o primeiro caractere for número ou símbolo, remove-o automaticamente.
   */
  const handleNameChange = (text: string) => {
    if (text.length > 0) {
      // Se o primeiro caractere não for uma letra (A-Z ou acentuadas), remove-o
      const cleanText = text.replace(/^[^a-zA-ZÀ-ÿ]+/, '');
      setName(cleanText);
    } else {
      setName('');
    }
  };

  /**
   * Formata número inteiro com pontos de milhar (limite até 1.000.000)
   */
  const formatNumberWithDots = (value: string): string => {
    const raw = value.replace(/[^0-9]/g, '');
    if (!raw) return '';
    const numeric = parseInt(raw, 10);
    if (numeric > MAX_VALUE) {
      return MAX_VALUE.toLocaleString('pt-PT');
    }
    return numeric.toLocaleString('pt-PT');
  };

  const handlePriceChange = (text: string) => {
    const formatted = formatNumberWithDots(text);
    setSalePrice(formatted);
  };

  const parseNumericInput = (val: string): number => {
    if (!val) return 0;
    const clean = val.replace(/\./g, '').trim();
    const parsed = parseInt(clean, 10);
    return isNaN(parsed) ? 0 : parsed;
  };

  const parsedSalePrice = parseNumericInput(salePrice);

  // Validações estritas: nome deve começar por caracteres válidos e preço > 0
  const nameError = name.trim().length > 0 && !isValidProductName(name);
  const canSave = name.trim().length > 0 && !nameError && parsedSalePrice > 0;

  async function handleSave() {
    if (!canSave || saving) return;
    setSaving(true);
    try {
      await productRepo.update(id, {
        name: name.trim(),
        unit,
        salePrice: parsedSalePrice,
        photoUri,
        categoryId,
      });
      router.back();
    } catch {
      Alert.alert('Erro', 'Não foi possível guardar as alterações.');
      setSaving(false);
    }
  }

  return (
    <DismissKeyboardView>
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 20}
      >
        {/* Header com Safe Area real */}
        <View style={[styles.header, { paddingTop: Math.max(insets.top, 16) + 8 }]}>
          <Pressable
            style={({ pressed }) => [styles.iconBtn, pressed && styles.btnPressed]}
            onPress={() => {
              router.back();
            }}
            hitSlop={12}
          >
            <ArrowLeft size={22} color={theme.colors.onBackground} />
          </Pressable>

          <Text style={styles.headerTitle}>Editar Produto</Text>
          <View style={{ width: 20 }} />
        </View>

        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 110 }]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Picker de Foto */}
          <View style={styles.photoSection}>
            <ProductPhotoPicker productId={id} photoUri={photoUri} onChange={setPhotoUri} />
          </View>

          {/* Grupo 1: Identificação */}
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Identificação</Text>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>
                Nome do produto <Text style={styles.required}>*</Text>
              </Text>
              <TextInput
                style={[styles.input, isNameFocused && styles.inputFocused, nameError && styles.inputError]}
                value={name}
                onChangeText={handleNameChange}
                onFocus={() => setIsNameFocused(true)}
                onBlur={() => setIsNameFocused(false)}
                placeholder="Ex: Coca-Cola 33cl"
                placeholderTextColor={theme.colors.outline}
              />
              {nameError && (
                <Text style={styles.errorText}>
                  O nome deve começar com letras e não pode conter apenas números.
                </Text>
              )}
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Categoria</Text>
              <CategoryPicker categoryId={categoryId} onChange={setCategoryId} />
            </View>
          </View>

          {/* Grupo 2: Venda & Formato */}
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Venda & Preço (Máx: 1.000.000 Kz)</Text>

            <View style={styles.inputGroup}>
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
                        pressed && styles.btnPressed,
                      ]}
                      onPress={() => {
                        setUnit(u.value);
                      }}
                    >
                      <Text style={[styles.unitChipText, isActive && styles.unitChipTextActive]}>
                        {u.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>
                {getPriceLabel(unit)} (Kz) <Text style={styles.required}>*</Text>
              </Text>
              <View style={[styles.priceInputContainer, isPriceFocused && styles.inputFocused]}>
                <Text style={styles.currencyPrefix}>Kz</Text>
                <TextInput
                  style={styles.priceInput}
                  keyboardType="number-pad"
                  value={salePrice}
                  onChangeText={handlePriceChange}
                  onFocus={() => setIsPriceFocused(true)}
                  onBlur={() => setIsPriceFocused(false)}
                  placeholder="0"
                  placeholderTextColor={theme.colors.outline}
                />
              </View>
            </View>
          </View>
        </ScrollView>

        {/* Footer Fixo na Base */}
        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) }]}>
          <Pressable
            style={({ pressed }) => [
              styles.saveBtn,
              !canSave && styles.saveBtnDisabled,
              pressed && canSave && styles.btnPressed,
            ]}
            onPress={handleSave}
            disabled={!canSave || saving}
          >
            <Text style={[styles.saveBtnText, !canSave && styles.saveBtnTextDisabled]}>
              {saving ? 'A guardar...' : 'Guardar Alterações'}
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
    paddingHorizontal: 16,
    paddingBottom: 12,
    backgroundColor: theme.colors.background,
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: theme.colors.surfaceContainerLow ?? '#f2f2f7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    color: theme.colors.onBackground,
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  content: {
    paddingHorizontal: 16,
    paddingTop: 8,
    gap: 16,
  },
  photoSection: {
    alignItems: 'center',
    marginVertical: 8,
  },
  card: {
    backgroundColor: theme.colors.surfaceContainerLowest ?? '#ffffff',
    borderRadius: 16,
    padding: 16,
    gap: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 1,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant ?? 'rgba(0,0,0,0.05)',
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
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
    fontWeight: '600',
  },
  input: {
    backgroundColor: theme.colors.surfaceContainerLow ?? '#f7f7f8',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 13,
    fontSize: 15,
    color: theme.colors.onBackground,
    borderWidth: 1.5,
    borderColor: 'transparent',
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
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.surfaceContainerLow ?? '#f7f7f8',
    borderRadius: theme.rounded.default,
    paddingHorizontal: 16,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  currencyPrefix: {
    fontSize: 15,
    fontWeight: '700',
    color: theme.colors.primary,
    marginRight: 8,
  },
  priceInput: {
    flex: 1,
    paddingVertical: 13,
    fontSize: 16,
    fontWeight: '600',
    color: theme.colors.onBackground,
  },
  inputFocused: {
    borderColor: theme.colors.primary,
    backgroundColor: theme.colors.surfaceContainerLowest ?? '#ffffff',
  },
  unitRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  unitChip: {
    backgroundColor: theme.colors.surfaceContainerLow ?? '#f7f7f8',
    borderRadius: 20,
    paddingVertical: 9,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant ?? 'transparent',
  },
  unitChipActive: {
    backgroundColor: theme.colors.primary,
    borderColor: theme.colors.primary,
  },
  unitChipText: {
    color: theme.colors.onSurfaceVariant,
    fontSize: 13,
    fontWeight: '500',
  },
  unitChipTextActive: {
    color: theme.colors.onPrimary,
    fontWeight: '700',
  },
  footer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 16,
    paddingTop: 12,
    backgroundColor: theme.colors.background,
    borderTopWidth: 1,
    borderTopColor: theme.colors.outlineVariant ?? 'rgba(0,0,0,0.06)',
  },
  saveBtn: {
    flexDirection: 'row',
    gap: 8,
    backgroundColor: theme.colors.primary,
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: theme.colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 3,
  },
  saveBtnDisabled: {
    backgroundColor: theme.colors.surfaceContainerLow ?? '#e5e5ea',
    shadowOpacity: 0,
    elevation: 0,
  },
  saveBtnText: {
    color: theme.colors.onPrimary,
    fontSize: 16,
    fontWeight: '700',
  },
  saveBtnTextDisabled: {
    color: theme.colors.outline ?? '#a1a1a6',
  },
  btnPressed: {
    opacity: 0.85,
    transform: [{ scale: 0.97 }],
  },
});