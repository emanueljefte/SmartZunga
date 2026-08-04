import { ScreenHeader } from '@/src/components/ScreenHeader';
import { COLORS } from '@/src/constants/colors';
import { getCategoriesForType } from '@/src/constants/expense-categories';
import { db } from '@/src/db/client';
import { ExpenseRepository } from '@/src/repositories/expense.repository';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

const expenseRepo = new ExpenseRepository(db);

export default function NovoGasto() {
  const { type: initialType } = useLocalSearchParams<{ type?: 'gasto' | 'retirada_pessoal' }>();
  const [type, setType] = useState<'gasto' | 'entrada' | 'retirada_pessoal'>(initialType ?? 'gasto');
  const [category, setCategory] = useState<string | null>(null);
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [saving, setSaving] = useState(false);

  const categories = getCategoriesForType(type);

  useEffect(() => {
    setCategory(null);
  }, [type]);

  const canSave = category !== null && Number(amount) > 0;

  async function handleSave() {
    if (!canSave || saving) return;
    setSaving(true);

    try {
      await expenseRepo.create({ type, category: category!, description: description.trim(), amount: Number(amount) });
      router.back();
    } catch {
      Alert.alert('Erro', 'Não foi possível guardar.');
      setSaving(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 20}
    >
      <ScreenHeader title="Novo registo" />

      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        <View style={styles.typeRow}>
          <Pressable style={[styles.typeChip, type === 'gasto' && styles.typeChipActiveGasto]} onPress={() => setType('gasto')}>
            <Text style={[styles.typeChipText, type === 'gasto' && styles.typeChipTextActive]}>Gasto negócio</Text>
          </Pressable>
          <Pressable style={[styles.typeChip, type === 'retirada_pessoal' && styles.typeChipActiveRetirada]} onPress={() => setType('retirada_pessoal')}>
            <Text style={[styles.typeChipText, type === 'retirada_pessoal' && styles.typeChipTextActive]}>Para casa</Text>
          </Pressable>
          <Pressable style={[styles.typeChip, type === 'entrada' && styles.typeChipActiveRecompensa]} onPress={() => setType('entrada')}>
            <Text style={[styles.typeChipText, type === 'entrada' && styles.typeChipTextActive]}>Entrada</Text>
          </Pressable>
        </View>

        <Text style={styles.label}>Categoria</Text>
        <View style={styles.categoryGrid}>
          {categories.map((cat) => {
            const Icon = cat.icon;
            const selected = category === cat.key;
            return (
              <Pressable
                key={cat.key}
                style={[styles.categoryTile, selected && styles.categoryTileActive]}
                onPress={() => setCategory(cat.key)}
              >
                <Icon color={selected ? '#FFFFFF' : COLORS.textMuted} size={22} />
                <Text style={[styles.categoryLabel, selected && styles.categoryLabelActive]}>{cat.label}</Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={styles.label}>Valor (Kz)</Text>
        <TextInput
          style={styles.input}
          placeholder="0"
          placeholderTextColor={COLORS.textMuted}
          keyboardType="numeric"
          value={amount}
          onChangeText={setAmount}
        />

        <Text style={styles.label}>Detalhe (opcional)</Text>
        <TextInput
          style={styles.input}
          placeholder="Ex: candongueiro até ao mercado"
          placeholderTextColor={COLORS.textMuted}
          value={description}
          onChangeText={setDescription}
        />

        <Pressable style={[styles.saveBtn, !canSave && styles.saveBtnDisabled]} onPress={handleSave} disabled={!canSave || saving}>
          <Text style={styles.saveBtnText}>{saving ? 'A guardar...' : 'Guardar'}</Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: 20, paddingTop: 4, paddingBottom: 40, gap: 6 },
  typeRow: { flexDirection: 'row', gap: 10, marginBottom: 8 },
  typeChip: { flex: 1, backgroundColor: COLORS.surface, borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  typeChipActiveGasto: { backgroundColor: COLORS.danger },
  typeChipActiveRecompensa: { backgroundColor: COLORS.primary },
  typeChipText: { color: '#8A8A8A', fontSize: 14, fontWeight: '600' },
  typeChipTextActive: { color: '#FFFFFF' },
  label: { color: '#8A8A8A', fontSize: 13, marginTop: 14, marginBottom: 6 },
  inputWithMic: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  input: { backgroundColor: COLORS.surface, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 14, fontSize: 16, color: '#FFFFFF' },
  saveBtn: { backgroundColor: COLORS.primary, borderRadius: 12, paddingVertical: 16, alignItems: 'center', marginTop: 28 },
  saveBtnDisabled: { backgroundColor: COLORS.surface },
  saveBtnText: { color: '#FFFFFF', fontSize: 16, fontWeight: '600' },
  inputFlex: { flex: 1 },
  typeChipActiveRetirada: { backgroundColor: COLORS.accent },
  categoryGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  categoryTile: {
    width: '30%',
    aspectRatio: 1,
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    padding: 8,
  },
  categoryTileActive: { backgroundColor: COLORS.primary },
  categoryLabel: { color: COLORS.textMuted, fontSize: 11, fontWeight: '600', textAlign: 'center' },
  categoryLabelActive: { color: '#FFFFFF' },
});