import { ProductPhotoPicker } from '@/src/components/ProductPhotoPicker';
import { ScreenLayout } from '@/src/components/ScreenLayout';
import { COLORS } from '@/src/constants/colors';
import { db } from '@/src/db/client';
import { InventoryRepository } from '@/src/repositories/inventory.repository';
import { ProductRepository } from '@/src/repositories/product.repository';
import { randomUUID } from 'expo-crypto';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

const productRepo = new ProductRepository(db);
const inventoryRepo = new InventoryRepository(db);

const UNITS = [
  { value: 'unidade', label: 'Unidade' },
  { value: 'kg', label: 'Kg' },
  { value: 'litro', label: 'Litro' },
  { value: 'pacote', label: 'Pacote' },
] as const;

export default function NovoProduto() {
  const [name, setName] = useState('');
  const [unit, setUnit] = useState<(typeof UNITS)[number]['value']>('unidade');
  const [salePrice, setSalePrice] = useState('');
  const [costPrice, setCostPrice] = useState('');
  const [initialStock, setInitialStock] = useState('');
  const [saving, setSaving] = useState(false);
  // gera o id ANTES de guardar, para a foto já nascer associada ao id certo
  // (senão teríamos de mover o ficheiro depois de criar o produto)
  const [draftId] = useState(() => randomUUID());
  const [photoUri, setPhotoUri] = useState<string | null>(null);

  const canSave = name.trim().length > 0 && Number(salePrice) > 0 && Number(costPrice) > 0;

  async function handleSave() {
    if (!canSave || saving) return;
    setSaving(true);

    try {
      await productRepo.createWithId(draftId, {
        name: name.trim(),
        unit,
        salePrice: Number(salePrice),
        costPrice: Number(costPrice),
        photoUri,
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

      router.back();
    } catch {
      Alert.alert('Erro', 'Não foi possível guardar o produto.');
      setSaving(false);
    }
  }

  return (
    <ScreenLayout title='Novo Produto' >
      <ProductPhotoPicker productId={draftId} photoUri={photoUri} onChange={setPhotoUri} />
      <Text style={styles.label}>Nome do produto</Text>
      <TextInput
        style={styles.input}
        placeholder="Ex: Óleo 1L"
        placeholderTextColor={COLORS.textMuted}
        value={name}
        onChangeText={setName}
        autoFocus
      />

      <Text style={styles.label}>Unidade</Text>
      <View style={styles.unitRow}>
        {UNITS.map((u) => (
          <Pressable
            key={u.value}
            style={[styles.unitChip, unit === u.value && styles.unitChipActive]}
            onPress={() => setUnit(u.value)}
          >
            <Text style={[styles.unitChipText, unit === u.value && styles.unitChipTextActive]}>
              {u.label}
            </Text>
          </Pressable>
        ))}
      </View>

      <Text style={styles.label}>Preço de venda (Kz)</Text>
      <TextInput
        style={styles.input}
        placeholder="0"
        placeholderTextColor={COLORS.textMuted}
        keyboardType="numeric"
        value={salePrice}
        onChangeText={setSalePrice}
      />

        <Text style={styles.label}>Quanto pagaste por unidade (Kz)</Text>
        <TextInput
          style={styles.input}
          placeholder='0'
          placeholderTextColor={COLORS.textMuted}
          keyboardType='numeric'
          value={costPrice}
          onChangeText={setCostPrice}
        />
        {Number(salePrice) > 0 && Number(costPrice) > 0 && (
          <Text style={styles.marginHint}>
            Lucro por unidade: {(Number(salePrice) - Number(costPrice)).toLocaleString('pt-AO')} Kz
          </Text>
        )}
      <Text style={styles.label}>Quantidade inicial (opcional)</Text>
      <TextInput
        style={styles.input}
        placeholder="0"
        placeholderTextColor={COLORS.textMuted}
        keyboardType="numeric"
        value={initialStock}
        onChangeText={setInitialStock}
      />

      <Pressable style={[styles.saveBtn, !canSave && styles.saveBtnDisabled]} onPress={handleSave} disabled={!canSave || saving}>
        <Text style={styles.saveBtnText}>{saving ? 'A guardar...' : 'Guardar produto'}</Text>
      </Pressable>
    </ScreenLayout>

  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background, padding: 20, gap: 6 },
  label: { color: '#8A8A8A', fontSize: 13, marginTop: 14, marginBottom: 6 },
  input: { backgroundColor: COLORS.surface, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 14, fontSize: 16, color: '#FFFFFF' },
  unitRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  unitChip: { backgroundColor: COLORS.surface, borderRadius: 20, paddingVertical: 8, paddingHorizontal: 16 },
  unitChipActive: { backgroundColor: COLORS.primary },
  unitChipText: { color: '#8A8A8A', fontSize: 13 },
  unitChipTextActive: { color: '#FFFFFF', fontWeight: '600' },
  saveBtn: { backgroundColor: COLORS.primary, borderRadius: 12, paddingVertical: 16, alignItems: 'center', marginTop: 28 },
  saveBtnDisabled: { backgroundColor: COLORS.surface },
  saveBtnText: { color: '#FFFFFF', fontSize: 16, fontWeight: '600' },
  content: {
    padding: 20,
    paddingTop: 4,
    paddingBottom: 40,
    gap: 6,
  },
  marginHint: {color: COLORS.primary, fontSize: 13, fontWeight: '600', marginTop: -2, marginBottom: 4}
});