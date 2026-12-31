import { useVariantTerm } from '@/src/components/VariantTermContext';
import { theme } from '@/src/constants/theme';
import { db } from '@/src/db/client';
import { InventoryRepository } from '@/src/repositories/inventory.repository';
import { ProductRepository } from '@/src/repositories/product.repository';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { CenteredModal } from './CenteredModal';

const productRepo = new ProductRepository(db);
const inventoryRepo = new InventoryRepository(db);

type Row = { id: string; name: string; stock: number; qty: string };

type Props = {
  groupName: string;
  purchaseLabel?: string | null;
  purchaseFactor?: number;
  onChanged: () => void;
};

/** Entrada de stock de vários sabores de uma só vez (ex: comprei 2 laranja e 3 limão). */
export function FamilyStockEntry({ groupName, purchaseLabel, purchaseFactor = 1, onChanged }: Props) {
  const term = useVariantTerm();
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<Row[]>([]);
  const [saving, setSaving] = useState(false);
  const byPack = !!purchaseLabel && purchaseFactor > 1;

  async function show() {
    const all = await productRepo.findAllWithStockAndCategory();
    setRows(
      all
        .filter((p) => p.groupName === groupName)
        .sort((a, b) => a.name.localeCompare(b.name, 'pt'))
        .map((p) => ({ id: p.id, name: p.name, stock: p.stock, qty: '' }))
    );
    setOpen(true);
  }

  const toUnits = (q: string) => Math.round((parseFloat(q.replace(',', '.')) || 0) * (byPack ? purchaseFactor : 1));
  const filled = rows.filter((r) => toUnits(r.qty) > 0);

  async function save() {
    if (filled.length === 0 || saving) return;
    setSaving(true);
    try {
      for (const r of filled) {
        await inventoryRepo.addMovement({ productId: r.id, type: 'entrada', quantity: toUnits(r.qty), reasonCategory: 'compra', reason: 'Compra de stock' });
      }
      setOpen(false);
      onChanged();
    } catch (e) {
      Alert.alert('Erro', 'Não foi possível registar a entrada.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Pressable style={styles.btn} onPress={show}>
        <Text style={styles.btnText}>Entrada de {term.many} · {groupName}</Text>
      </Pressable>
      <CenteredModal visible={open} onClose={() => setOpen(false)}>
        <Text style={styles.title}>Que {term.many} compraste?</Text>
        <Text style={styles.sub}>{byPack ? `Quantidade em ${purchaseLabel} (1 = ${purchaseFactor} un). Deixa vazio o que não compraste.` : 'Escreve só os que compraste.'}</Text>
        <ScrollView style={{ maxHeight: 320 }} keyboardShouldPersistTaps="handled">
          {rows.map((r) => (
            <View key={r.id} style={styles.row}>
              <View style={{ flex: 1 }}>
                <Text style={styles.name}>{r.name}</Text>
                <Text style={styles.sub}>Stock: {r.stock}</Text>
              </View>
              <TextInput
                style={styles.input}
                keyboardType="decimal-pad"
                placeholder="0"
                placeholderTextColor={theme.colors.placeholder}
                value={r.qty}
                onChangeText={(t) => setRows((l) => l.map((x) => (x.id === r.id ? { ...x, qty: t.replace(/[^0-9.,]/g, '') } : x)))}
              />
            </View>
          ))}
        </ScrollView>
        <Pressable style={[styles.save, filled.length === 0 && { opacity: 0.4 }]} disabled={filled.length === 0 || saving} onPress={save}>
          <Text style={styles.saveText}>{saving ? 'A guardar...' : `Registar entrada (${filled.length})`}</Text>
        </Pressable>
      </CenteredModal>
    </>
  );
}

const styles = StyleSheet.create({
  btn: { backgroundColor: theme.colors.surfaceContainerLow, borderRadius: 14, padding: 14, alignItems: 'center', marginBottom: 12 },
  btnText: { color: theme.colors.primary, fontWeight: '700', fontSize: 14 },
  title: { fontSize: 17, fontWeight: '800', color: theme.colors.onSurface },
  sub: { fontSize: 12, color: theme.colors.onSurfaceVariant, marginTop: 2, marginBottom: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 },
  name: { fontSize: 14, fontWeight: '600', color: theme.colors.onSurface },
  input: { width: 80, height: 42, borderRadius: 12, backgroundColor: theme.colors.surfaceContainerLow, paddingHorizontal: 10, textAlign: 'center', color: theme.colors.onSurface },
  save: { backgroundColor: theme.colors.primary, borderRadius: 14, height: 48, alignItems: 'center', justifyContent: 'center', marginTop: 12 },
  saveText: { color: theme.colors.onPrimary, fontWeight: '800' },
});
