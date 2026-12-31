import { CenteredModal } from '@/src/components/CenteredModal';
import { ExtraItem, extrasToMovement, extrasTotal, PurchaseExtras } from '@/src/components/PurchaseExtras';
import { theme } from '@/src/constants/theme';
import { getUnitSuffix } from '@/src/constants/unit-labels';
import { db } from '@/src/db/client';
import { InventoryRepository } from '@/src/repositories/inventory.repository';
import { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

const inventoryRepo = new InventoryRepository(db);

export type PurchaseTarget = {
  id: string;
  name: string;
  unit: string;
  purchaseLabel?: string | null;
  purchaseFactor?: number;
};

const num = (t: string) => parseFloat(t.replace(',', '.')) || 0;
const digits = (t: string) => t.replace(/[^0-9]/g, '');

/** "Comprei": quantidade, quanto pagou e gastos da compra → stock e custo por unidade. */
export function PurchaseModal({ target, onClose, onDone }: { target: PurchaseTarget | null; onClose: () => void; onDone: () => void }) {
  const [qty, setQty] = useState('');
  const [paid, setPaid] = useState('');
  const [extrasList, setExtrasList] = useState<ExtraItem[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (target) {
      setQty('');
      setPaid('');
      setExtrasList([]);
    }
  }, [target?.id]);

  if (!target) return <CenteredModal visible={false} onClose={onClose}>{null}</CenteredModal>;

  const byPack = !!target.purchaseLabel && (target.purchaseFactor ?? 1) > 1;
  const factor = byPack ? target.purchaseFactor! : 1;
  const units = Math.round(num(qty) * factor * 100) / 100;
  const extras = extrasTotal(extrasList);
  const unitCost = units > 0 && num(paid) > 0 ? (num(paid) + extras) / units : 0;
  const label = byPack ? target.purchaseLabel! : getUnitSuffix(target.unit, 2);
  const valid = units > 0 && num(paid) > 0;

  async function save() {
    if (!valid || busy) return;
    setBusy(true);
    try {
      await inventoryRepo.addMovement({
        productId: target!.id,
        type: 'entrada',
        quantity: units,
        reasonCategory: 'compra',
        reason: 'Compra de stock',
        unitCost: num(paid) / units,
        extras: extrasToMovement(extrasList),
      });
      onDone();
    } catch (e) {
      Alert.alert('Erro', e instanceof Error ? e.message : 'Não foi possível registar a compra.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <CenteredModal visible onClose={onClose}>
      <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <Text style={styles.title}>Comprei {target.name}</Text>

        <Text style={styles.label}>Quantos {label} compraste?</Text>
        <TextInput style={styles.input} keyboardType="decimal-pad" placeholder="0" placeholderTextColor={theme.colors.placeholder} value={qty} onChangeText={(t) => setQty(t.replace(/[^0-9.,]/g, ''))} />
        {byPack && units > 0 && <Text style={styles.hint}>= {units} {getUnitSuffix(target.unit, units)}</Text>}

        <Text style={styles.label}>Quanto pagaste pela mercadoria? (Kz)</Text>
        <TextInput style={styles.input} keyboardType="number-pad" placeholder="0" placeholderTextColor={theme.colors.placeholder} value={paid} onChangeText={(t) => setPaid(digits(t))} />

        <PurchaseExtras value={extrasList} onChange={setExtrasList} />

        {unitCost > 0 && (
          <Text style={styles.result}>
            Cada {getUnitSuffix(target.unit, 1)} fica a {Math.round(unitCost * 100) / 100} Kz{extras > 0 ? ' (com os gastos da compra)' : ''}.
          </Text>
        )}

        <View style={styles.actions}>
          <Pressable style={styles.secondary} onPress={onClose}><Text style={styles.secondaryText}>Cancelar</Text></Pressable>
          <Pressable style={[styles.primary, (!valid || busy) && { opacity: 0.4 }]} disabled={!valid || busy} onPress={save}>
            <Text style={styles.primaryText}>Guardar compra</Text>
          </Pressable>
        </View>
      </ScrollView>
    </CenteredModal>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 17, fontWeight: '800', color: theme.colors.onSurface, marginBottom: 4 },
  label: { fontSize: 13, fontWeight: '600', color: theme.colors.onSurface, marginTop: 12 },
  hint: { fontSize: 12, color: theme.colors.onSurfaceVariant, marginTop: 4 },
  input: { backgroundColor: theme.colors.surfaceContainerLow, borderRadius: 12, paddingHorizontal: 12, height: 44, fontSize: 14, color: theme.colors.onSurface, marginTop: 6 },
  result: { marginTop: 14, fontSize: 14, fontWeight: '700', color: theme.colors.primary },
  actions: { flexDirection: 'row', gap: 10, marginTop: 18 },
  secondary: { height: 48, paddingHorizontal: 18, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.surfaceContainerLow },
  secondaryText: { color: theme.colors.onSurface, fontWeight: '700' },
  primary: { flex: 1, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.primary },
  primaryText: { color: theme.colors.onPrimary, fontWeight: '800' },
});
