import { CategoryPicker } from '@/src/components/CategoryPicker';
import { DismissKeyboardView } from '@/src/components/DismissKeyboardView';
import { ProductPhotoPicker } from '@/src/components/ProductPhotoPicker';
import theme from '@/src/constants/theme';
import { getPriceLabel } from '@/src/constants/unit-labels';
import { db } from '@/src/db/client';
import { ProductRepository } from '@/src/repositories/product.repository';
import { router, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, Check, Trash2 } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

const productRepo = new ProductRepository(db);

const UNITS = [
  { value: 'unidade', label: 'Unidade' },
  { value: 'kg', label: 'Kg' },
  { value: 'litro', label: 'Litro' },
  { value: 'pacote', label: 'Pacote/Saco' },
] as const;

export default function EditarProduto() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [name, setName] = useState('');
  const [unit, setUnit] = useState<(typeof UNITS)[number]['value']>('unidade');
  const [salePrice, setSalePrice] = useState('');
  const [costPrice, setCostPrice] = useState('');
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [categoryId, setCategoryId] = useState<string | null>(null);

  useEffect(() => {
    productRepo.findById(id).then((p) => {
      if (!p) return;
      setName(p.name);
      setUnit(p.unit);
      setSalePrice(String(p.salePrice));
      setCostPrice(p.costPrice === null ? "" : String(p.costPrice));
      setPhotoUri(p.photoUri);
      setCategoryId(p.categoryId)
    });

  }, [id]);

  const canSave = name.trim().length > 0 && Number(salePrice) > 0;

  async function handleSave() {
    if (!canSave || saving) return;
    setSaving(true);
    try {
      await productRepo.update(id, {
        name: name.trim(),
        unit,
        salePrice: Number(salePrice),
        costPrice: Number(costPrice) > 0 ? Number(costPrice) : undefined,
        photoUri,
        categoryId
      });
      router.back();
    } catch {
      Alert.alert('Erro', 'Não foi possível guardar as alterações.');
      setSaving(false);
    }
  }

  function handleDelete() {
    Alert.alert(
      'Eliminar produto',
      `Tens a certeza que queres eliminar "${name}"? O histórico de faturas já emitidas não é afetado, mas o produto deixa de aparecer no stock.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Eliminar',
          style: 'destructive',
          onPress: async () => {
            await productRepo.softDelete(id);
            router.dismissTo('/(tabs)/estoque');
          },
        },
      ]
    );
  }

  return (
    <DismissKeyboardView>
      <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.header}>
          <Pressable style={styles.backBtn} onPress={() => router.back()} hitSlop={12}>
            <ArrowLeft size={22} color={theme.colors.onBackground} />
          </Pressable>
          <Text style={styles.headerTitle}>Editar Produto</Text>
          <Pressable style={styles.deleteBtn} onPress={handleDelete} hitSlop={12}>
            <Trash2 size={20} color={theme.colors.error} />
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.photoSection}>
            <ProductPhotoPicker productId={id} photoUri={photoUri} onChange={setPhotoUri} />
          </View>

          <Text style={styles.label}>Nome do produto</Text>
          <TextInput style={styles.input} value={name} onChangeText={setName} />

          <Text style={styles.label}>Categoria (opcional)</Text>
          <CategoryPicker categoryId={categoryId} onChange={setCategoryId} />

          <Text style={styles.label}>Como vendes este produto?</Text>
          <View style={styles.unitRow}>
            {UNITS.map((u) => (
              <Pressable
                key={u.value}
                style={[styles.unitChip, unit === u.value && styles.unitChipActive]}
                onPress={() => setUnit(u.value)}
              >
                <Text style={[styles.unitChipText, unit === u.value && styles.unitChipTextActive]}>{u.label}</Text>
              </Pressable>
            ))}
          </View>

          <View style={styles.priceRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>{getPriceLabel(unit)} (Kz)</Text>
              <TextInput style={styles.input} keyboardType="numeric" value={salePrice} onChangeText={setSalePrice} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Custo {getPriceLabel(unit).toLowerCase()} (Kz)</Text>
              <TextInput style={styles.input} keyboardType="numeric" value={costPrice} onChangeText={setCostPrice} />
            </View>
          </View>
        </ScrollView>

        <View style={styles.footer}>
          <Pressable style={[styles.saveBtn, !canSave && styles.saveBtnDisabled]} onPress={handleSave} disabled={!canSave || saving}>
            <Text style={styles.saveBtnText}>{saving ? 'A guardar...' : 'Guardar Alterações'}</Text>
            {canSave && !saving && <Check size={20} color={theme.colors.onPrimary} />}
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </DismissKeyboardView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.background },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, paddingTop: 40, paddingBottom: 12 },
  backBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  deleteBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { color: theme.colors.onBackground, fontSize: 16, fontWeight: '600' },
  content: { padding: 20, gap: 6 },
  photoSection: { alignItems: 'center', marginBottom: 16 },
  label: { color: theme.colors.onSurfaceVariant, fontSize: 13, marginTop: 14, marginBottom: 6 },
  input: { backgroundColor: theme.colors.surfaceContainerLow, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 14, fontSize: 16, color: theme.colors.onBackground },
  unitRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  unitChip: { backgroundColor: theme.colors.surfaceContainerLow, borderRadius: 20, paddingVertical: 8, paddingHorizontal: 16 },
  unitChipActive: { backgroundColor: theme.colors.primary },
  unitChipText: { color: theme.colors.onSurfaceVariant, fontSize: 13 },
  unitChipTextActive: { color: theme.colors.onPrimary, fontWeight: '600' },
  priceRow: { flexDirection: 'row', gap: 12 },
  footer: { padding: 20, borderTopWidth: 1, borderTopColor: theme.colors.outlineVariant },
  saveBtn: { flexDirection: 'row', gap: 8, backgroundColor: theme.colors.primary, borderRadius: 12, paddingVertical: 16, alignItems: 'center', justifyContent: 'center' },
  saveBtnDisabled: { backgroundColor: theme.colors.surfaceContainerLow },
  saveBtnText: { color: theme.colors.onPrimary, fontSize: 16, fontWeight: '600' },
});