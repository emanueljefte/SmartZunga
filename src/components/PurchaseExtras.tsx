import { theme } from '@/src/constants/theme';
import { Plus, X } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

export type ExtraItem = { key: string; type: string; amount: string };

/** Tipos de gasto da compra. "Transporte" vai para frete; os restantes para "outros gastos". */
const TYPES = ['Transporte', 'Carregador', 'Taxa', 'Embalagem/saco', 'Outro'];

const digits = (t: string) => t.replace(/[^0-9]/g, '');

export const extrasTotal = (items: ExtraItem[]) => items.reduce((s, i) => s + (parseInt(i.amount || '0', 10) || 0), 0);

/** Converte a lista no formato aceite pelo repositório ({ transport, other }). */
export function extrasToMovement(items: ExtraItem[]) {
  let transport = 0;
  let other = 0;
  for (const i of items) {
    const v = parseInt(i.amount || '0', 10) || 0;
    if (i.type === 'Transporte') transport += v;
    else other += v;
  }
  return { transport, other };
}

/**
 * "Gastos da compra": começa vazio; tocas em "Adicionar gasto", escolhes o tipo
 * (transporte, carregador, taxa…) e o valor. Podes juntar quantos precisares.
 */
export function PurchaseExtras({ value, onChange }: { value: ExtraItem[]; onChange: (v: ExtraItem[]) => void }) {
  const [choosing, setChoosing] = useState(false);

  const add = (type: string) => {
    onChange([...value, { key: Math.random().toString(36).slice(2), type, amount: '' }]);
    setChoosing(false);
  };
  const patch = (key: string, amount: string) => onChange(value.map((i) => (i.key === key ? { ...i, amount: digits(amount) } : i)));
  const remove = (key: string) => onChange(value.filter((i) => i.key !== key));

  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>Gastos da compra (opcional)</Text>
      {value.map((i) => (
        <View key={i.key} style={styles.row}>
          <Text style={styles.type}>{i.type}</Text>
          <TextInput
            style={styles.input}
            keyboardType="number-pad"
            placeholder="Kz"
            placeholderTextColor={theme.colors.placeholder}
            value={i.amount}
            onChangeText={(t) => patch(i.key, t)}
          />
          <Pressable hitSlop={8} onPress={() => remove(i.key)}>
            <X size={16} color={theme.colors.error} />
          </Pressable>
        </View>
      ))}
      {choosing ? (
        <View style={styles.chips}>
          {TYPES.map((t) => (
            <Pressable key={t} style={styles.chip} onPress={() => add(t)}>
              <Text style={styles.chipText}>{t}</Text>
            </Pressable>
          ))}
          <Pressable style={styles.cancel} onPress={() => setChoosing(false)}>
            <Text style={styles.cancelText}>Cancelar</Text>
          </Pressable>
        </View>
      ) : (
        <Pressable style={styles.add} onPress={() => setChoosing(true)}>
          <Plus size={16} color={theme.colors.primary} />
          <Text style={styles.addText}>{value.length === 0 ? 'Adicionar gasto (transporte, taxa…)' : 'Adicionar outro gasto'}</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginTop: 12, gap: 8 },
  label: { fontSize: 13, fontWeight: '600', color: theme.colors.onSurface },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  type: { flex: 1, fontSize: 14, fontWeight: '600', color: theme.colors.onSurface },
  input: { width: 110, height: 42, borderRadius: 12, backgroundColor: theme.colors.surfaceContainerLow, paddingHorizontal: 12, fontSize: 14, color: theme.colors.onSurface },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, backgroundColor: theme.colors.surfaceContainerLow, borderWidth: 1, borderColor: theme.colors.outlineVariant },
  chipText: { fontSize: 13, fontWeight: '600', color: theme.colors.onSurface },
  cancel: { paddingHorizontal: 12, paddingVertical: 8 },
  cancelText: { fontSize: 13, color: theme.colors.onSurfaceVariant },
  add: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4 },
  addText: { color: theme.colors.primary, fontWeight: '700', fontSize: 14 },
});
