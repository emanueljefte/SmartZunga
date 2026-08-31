import { DismissKeyboardView } from '@/src/components/DismissKeyboardView';
import { CATEGORIES_BY_TYPE, ExpenseType, TYPE_LABELS } from '@/src/constants/expense-categories';
import { theme } from '@/src/constants/theme';
import { db } from '@/src/db/client';
import { ExpenseRepository } from '@/src/repositories/expense.repository';
import { router, useLocalSearchParams } from 'expo-router';
import {
  ArrowLeft,
  Check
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

const expenseRepo = new ExpenseRepository(db);

export default function NovoGasto() {
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [saving, setSaving] = useState(false);
  const { type: initialType, category: initialCategory } = useLocalSearchParams<{
    type?: ExpenseType;
    category?: string;
  }>();
  const [type, setType] = useState<ExpenseType>(initialType ?? 'gasto');
  const [category, setCategory] = useState<string | null>(initialCategory ?? null);
  const categories = CATEGORIES_BY_TYPE[type] || [];

  const canSave = category !== null && Number(amount) > 0;

  const isFirstRender = useRef(true);
  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    setCategory(null);
  }, [type]);


  async function handleSave() {
    if (!canSave || saving) return;
    setSaving(true);

    try {
      await expenseRepo.create({
        type,
        category: category!,
        description: description.trim(),
        amount: Number(amount),
      });
      router.back();
    } catch {
      Alert.alert('Erro', 'Não foi possível guardar o registo.');
      setSaving(false);
    }
  }

  return (
    <DismissKeyboardView>
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {/* 1. Header do Ecrã */}
        <View style={styles.header}>
          <Pressable style={styles.backBtn} onPress={() => router.back()} hitSlop={12}>
            <ArrowLeft size={22} color={theme.colors.onBackground} />
          </Pressable>
          <Text style={styles.headerTitle}>Novo Registo</Text>
          <View style={{ width: 40 }} />
        </View>

        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* 2. Selector de Tipo de Movimento */}
          <Text style={styles.label}>Tipo de Movimento</Text>
          <View style={styles.typeRow}>
            {(['gasto', 'retirada_pessoal', 'extra'] as ExpenseType[]).map((t) => (
              <Pressable key={t} style={[styles.typeChip, type === t && styles.typeChipActive]} onPress={() => setType(t)}>
                <Text style={[styles.typeChipText, type === t && styles.typeChipTextActive]}>{TYPE_LABELS[t]}</Text>
              </Pressable>
            ))}
          </View>

          {/* 3. Grid de Categorias Visuais Alinhadas */}
          <Text style={styles.label}>Categoria</Text>
          <View style={styles.categoryGrid}>
            {categories.map((cat) => {
              const Icon = cat.icon;
              const isSelected = category === cat.key;
              return (
                <Pressable
                  key={cat.key}
                  style={[styles.categoryTile, isSelected && styles.categoryTileActive]}
                  onPress={() => setCategory(cat.key)}
                >
                  <View style={[styles.iconCircle, isSelected && styles.iconCircleActive]}>
                    <Icon
                      color={isSelected ? theme.colors.onPrimary : theme.colors.primary}
                      size={22}
                    />
                  </View>
                  <Text style={[styles.categoryLabel, isSelected && styles.categoryLabelActive]}>
                    {cat.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* 4. Campo de Valor */}
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Valor (Kz)</Text>
            <TextInput
              style={styles.input}
              placeholder="0"
              placeholderTextColor={theme.colors.outline}
              keyboardType="numeric"
              value={amount}
              onChangeText={setAmount}
            />
          </View>

          {/* 5. Campo de Detalhes Opcionais */}
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Detalhes (opcional)</Text>
            <TextInput
              style={styles.input}
              placeholder="Ex: Táxi para o mercado do Rangel"
              placeholderTextColor={theme.colors.outline}
              value={description}
              onChangeText={setDescription}
            />
          </View>
        </ScrollView>

        {/* 6. Botão Flutuante/Fixo de Guardar (Fat-Finger - 56px) */}
        <View style={styles.footer}>
          <Pressable
            style={[styles.saveBtn, !canSave && styles.saveBtnDisabled]}
            onPress={handleSave}
            disabled={!canSave || saving}
          >
            <Text style={styles.saveBtnText}>{saving ? 'A guardar...' : 'Guardar Registo'}</Text>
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
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: {
    ...theme.typography.headlineMd,
    color: theme.colors.onBackground,
  },
  content: {
    paddingHorizontal: theme.spacing.marginMobile,
    paddingTop: theme.spacing.stackLg,
    paddingBottom: 120,
  },
  label: {
    ...theme.typography.labelBold,
    color: theme.colors.onBackground,
    marginBottom: theme.spacing.stackSm,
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
  typeChipActiveGasto: {
    backgroundColor: theme.colors.primary,
    borderColor: theme.colors.primary,
  },
  typeChipActiveRetirada: {
    backgroundColor: theme.colors.tertiary,
    borderColor: theme.colors.tertiary,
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
  categoryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.gutter,
    marginBottom: theme.spacing.stackLg,
  },
  categoryTile: {
    width: '47.5%',
    backgroundColor: theme.colors.surfaceContainerLowest,
    borderRadius: theme.rounded.lg,
    padding: theme.spacing.stackMd,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
  },
  categoryTileActive: {
    borderColor: theme.colors.primary,
    backgroundColor: '#FFF8F5',
  },
  iconCircle: {
    width: 48,
    height: 48,
    borderRadius: theme.rounded.full,
    backgroundColor: theme.colors.surfaceContainerLow,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: theme.spacing.stackSm,
  },
  iconCircleActive: {
    backgroundColor: theme.colors.primary,
  },
  categoryLabel: {
    ...theme.typography.labelBold,
    color: theme.colors.onSurfaceVariant,
    fontSize: 13,
    textAlign: 'center',
  },
  categoryLabelActive: {
    color: theme.colors.primary,
  },
  inputGroup: {
    marginBottom: theme.spacing.stackLg,
  },
  input: {
    ...theme.typography.bodyLg,
    color: theme.colors.onBackground,
    backgroundColor: theme.colors.surfaceContainer,
    borderRadius: theme.rounded.default,
    paddingHorizontal: theme.spacing.stackMd,
    height: 52,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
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
    height: 56, // Fat-Finger Friendly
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
  saveBtnText: {
    ...theme.typography.mobileAction,
    color: theme.colors.onPrimary,
  },
});