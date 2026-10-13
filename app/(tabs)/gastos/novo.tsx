import { DismissKeyboardView } from '@/src/components/DismissKeyboardView';
import { CATEGORIES_BY_TYPE, ExpenseType, TYPE_LABELS } from '@/src/constants/expense-categories';
import { theme } from '@/src/constants/theme';
import { db } from '@/src/db/client';
import { ExpenseRepository } from '@/src/repositories/expense.repository';
import { router, useLocalSearchParams } from 'expo-router';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
} from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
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

const expenseRepo = new ExpenseRepository(db);

export default function NovoGasto() {
  const insets = useSafeAreaInsets();

  const { id, type: initialType, category: initialCategory } = useLocalSearchParams<{
    id?: string;
    type?: ExpenseType;
    category?: string;
  }>();

  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [saving, setSaving] = useState(false);
  const [type, setType] = useState<ExpenseType>(initialType ?? 'gasto');
  const [category, setCategory] = useState<string | null>(initialCategory ?? null);

  const categories = CATEGORIES_BY_TYPE[type] || [];
  const canSave = category !== null && Number(amount) > 0;

  const isFirstRender = useRef(true);

  // Se houver um ID, carrega os dados para edição
  useEffect(() => {
    if (!id) return;

    expenseRepo.findById(id).then((record) => {
      if (!record) return;
      setType(record.type);
      setCategory(record.category);
      setDescription(record.description ?? '');
      setAmount(record.amount ? record.amount.toString() : '');
    });
  }, [id]);

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    // Apenas limpa a categoria ao alterar o tipo manualmente se não estiver a carregar o registo inicial
    if (!id) {
      setCategory(null);
    }
  }, [type]);

  async function handleSave() {
    if (!canSave || saving) return;
    setSaving(true);

    try {
      if (id) {
        await expenseRepo.update(id, {
          type,
          category: category!,
          description: description.trim(),
          amount: Number(amount),
        });
      } else {
        await expenseRepo.create({
          type,
          category: category!,
          description: description.trim(),
          amount: Number(amount),
        });
      }
      router.back();
    } catch {
      Alert.alert('Erro', 'Não foi possível guardar o registo.');
      setSaving(false);
    }
  }

  const headerHeight = 56 + Math.max(insets.top, 16);

  return (
    <DismissKeyboardView>
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? headerHeight : 20}
      >
        {/* Header do Ecrã com Safe Area Top */}
        <View style={[styles.header, { paddingTop: Math.max(insets.top, 16) + 4 }]}>
          <Pressable
            style={({ pressed }) => [styles.backBtn, pressed && styles.btnPressed]}
            onPress={() => router.back()}
            hitSlop={12}
          >
            <ArrowLeft size={20} color={theme.colors.onBackground} />
          </Pressable>
          <Text style={styles.headerTitle}>{id ? 'Editar Movimento' : 'Novo Registo no Caixa'}</Text>
          <View style={{ width: 40 }} />
        </View>

        <ScrollView
          contentContainerStyle={[
            styles.content,
            { paddingBottom: Math.max(insets.bottom, 16) + 140 },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          automaticallyAdjustKeyboardInsets={true}
        >
          {/* Selector de Tipo de Movimento */}
          <Text style={styles.sectionLabel}>TIPO DE MOVIMENTO</Text>
          <View style={styles.typeRow}>
            {(['gasto', 'retirada_pessoal', 'extra'] as ExpenseType[]).map((t) => {
              const isActive = type === t;
              return (
                <Pressable
                  key={t}
                  style={({ pressed }) => [
                    styles.typeChip,
                    t === 'gasto' && isActive && styles.typeChipGastoActive,
                    t === 'retirada_pessoal' && isActive && styles.typeChipRetiradaActive,
                    t === 'extra' && isActive && styles.typeChipExtraActive,
                    pressed && styles.btnPressed,
                  ]}
                  onPress={() => setType(t)}
                >
                  <Text
                    style={[
                      styles.typeChipText,
                      isActive && styles.typeChipTextActive,
                    ]}
                    numberOfLines={1}
                  >
                    {TYPE_LABELS[t]}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* Grid de Categorias Visuais Alinhadas */}
          <View style={styles.categoryHeaderRow}>
            <Text style={styles.sectionLabel}>SELECCIONA A CATEGORIA</Text>
            {category && <Text style={styles.categoryBadge}>1 seleccionada</Text>}
          </View>

          <View style={styles.categoryGrid}>
            {categories.map((cat) => {
              const Icon = cat.icon;
              const isSelected = category === cat.key;
              return (
                <Pressable
                  key={cat.key}
                  style={({ pressed }) => [
                    styles.categoryTile,
                    isSelected && styles.categoryTileActive,
                    pressed && styles.btnPressed,
                  ]}
                  onPress={() => setCategory(cat.key)}
                >
                  {isSelected && (
                    <View style={styles.selectedCheckBadge}>
                      <CheckCircle2 size={16} color={theme.colors.primary} />
                    </View>
                  )}

                  <View
                    style={[
                      styles.iconCircle,
                      isSelected && styles.iconCircleActive,
                    ]}
                  >
                    <Icon
                      color={isSelected ? theme.colors.onPrimary : theme.colors.primary}
                      size={22}
                    />
                  </View>

                  <Text
                    style={[
                      styles.categoryLabel,
                      isSelected && styles.categoryLabelActive,
                    ]}
                    numberOfLines={2}
                  >
                    {cat.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* Campo de Valor em Grande */}
          <View style={styles.inputGroup}>
            <Text style={styles.sectionLabel}>VALOR (Kz)</Text>
            <View style={styles.amountInputContainer}>
              <Text style={styles.currencyPrefix}>Kz</Text>
              <TextInput
                style={styles.amountInput}
                placeholder="0"
                placeholderTextColor={theme.colors.outline}
                keyboardType="numeric"
                value={amount}
                onChangeText={(text) => {
                  // Remove tudo o que não for número para evitar caracteres inválidos
                  const numericOnly = text.replace(/[^0-9]/g, '');
                  setAmount(numericOnly);
                }}
              />
            </View>
          </View>

          {/* Campo de Detalhes Opcionais */}
          <View style={styles.inputGroup}>
            <Text style={styles.sectionLabel}>DETALHES DA TRANSAÇÃO (OPCIONAL)</Text>
            <TextInput
              style={styles.input}
              placeholder="Ex: Táxi para o mercado do Rangel"
              placeholderTextColor={theme.colors.outline}
              value={description}
              onChangeText={setDescription}
            />
          </View>
        </ScrollView>

        {/* Botão Fixo de Guardar com Safe Area Bottom */}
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
            <Text
              style={[
                styles.saveBtnText,
                !canSave && styles.saveBtnTextDisabled,
              ]}
            >
              {saving ? 'A guardar...' : id ? 'Guardar Alterações' : 'Guardar Registo'}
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
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.outlineVariant ?? 'rgba(0,0,0,0.06)',
    backgroundColor: theme.colors.surfaceContainerLowest ?? '#ffffff',
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: theme.colors.surfaceContainerLow ?? '#f2f2f7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: theme.colors.onBackground,
    letterSpacing: -0.3,
  },
  content: {
    paddingHorizontal: 16,
    paddingTop: 16,
    gap: 20,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: theme.colors.onSurfaceVariant,
    letterSpacing: 0.6,
    marginBottom: 6,
  },
  typeRow: {
    flexDirection: 'row',
    gap: 8,
  },
  typeChip: {
    flex: 1,
    backgroundColor: theme.colors.surfaceContainerLowest ?? '#ffffff',
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 4,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant ?? '#e5e5ea',
  },
  typeChipGastoActive: {
    backgroundColor: theme.colors.error ?? '#d32f2f',
    borderColor: theme.colors.error ?? '#d32f2f',
  },
  typeChipRetiradaActive: {
    backgroundColor: theme.colors.tertiary ?? '#e65100',
    borderColor: theme.colors.tertiary ?? '#e65100',
  },
  typeChipExtraActive: {
    backgroundColor: '#2e7d32',
    borderColor: '#2e7d32',
  },
  typeChipText: {
    color: theme.colors.onSurfaceVariant,
    fontSize: 12,
    fontWeight: '600',
  },
  typeChipTextActive: {
    color: '#ffffff',
    fontWeight: '700',
  },
  categoryHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  categoryBadge: {
    fontSize: 11,
    color: theme.colors.primary,
    fontWeight: '600',
  },
  categoryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  categoryTile: {
    width: '48.5%',
    backgroundColor: theme.colors.surfaceContainerLowest ?? '#ffffff',
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 12,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: theme.colors.outlineVariant ?? 'rgba(0,0,0,0.06)',
    position: 'relative',
  },
  categoryTileActive: {
    borderColor: theme.colors.primary,
    backgroundColor: '#FFF8F5',
  },
  selectedCheckBadge: {
    position: 'absolute',
    top: 8,
    right: 8,
  },
  iconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: theme.colors.surfaceContainerLow ?? '#f0f4f8',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  iconCircleActive: {
    backgroundColor: theme.colors.primary,
  },
  categoryLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: theme.colors.onSurfaceVariant,
    textAlign: 'center',
  },
  categoryLabelActive: {
    color: theme.colors.primary,
    fontWeight: '700',
  },
  inputGroup: {
    gap: 4,
  },
  amountInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.surfaceContainerLowest ?? '#ffffff',
    borderRadius: 14,
    paddingHorizontal: 16,
    height: 56,
    borderWidth: 1.5,
    borderColor: theme.colors.outlineVariant ?? 'rgba(0,0,0,0.08)',
  },
  currencyPrefix: {
    fontSize: 18,
    fontWeight: '700',
    color: theme.colors.primary,
    marginRight: 8,
  },
  amountInput: {
    flex: 1,
    fontSize: 20,
    fontWeight: '800',
    color: theme.colors.onBackground,
  },
  input: {
    fontSize: 14,
    fontWeight: '500',
    color: theme.colors.onBackground,
    backgroundColor: theme.colors.surfaceContainerLowest ?? '#ffffff',
    borderRadius: 14,
    paddingHorizontal: 16,
    height: 52,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant ?? 'rgba(0,0,0,0.08)',
  },
  footer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: theme.colors.surfaceContainerLowest ?? '#ffffff',
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: theme.colors.outlineVariant ?? 'rgba(0,0,0,0.06)',
  },
  saveBtn: {
    height: 52,
    backgroundColor: theme.colors.primary,
    borderRadius: 26,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    shadowColor: theme.colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 3,
  },
  saveBtnDisabled: {
    backgroundColor: theme.colors.surfaceContainerHigh ?? '#e5e5ea',
    shadowOpacity: 0,
    elevation: 0,
  },
  saveBtnText: {
    fontSize: 15,
    fontWeight: '700',
    color: theme.colors.onPrimary,
  },
  saveBtnTextDisabled: {
    color: theme.colors.outline ?? '#8e8e93',
  },
  btnPressed: {
    opacity: 0.85,
    transform: [{ scale: 0.97 }],
  },
});