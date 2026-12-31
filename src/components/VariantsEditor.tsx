import { useVariantTerm } from '@/src/components/VariantTermContext';
import { formatThousands, parseThousands } from '@/src/utils/number-format';
import { theme } from '@/src/constants/theme';
import { PriceAdvice } from '@/src/components/PriceAdvice';
import { Plus, X } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

export type VariantDraft = {
  key: string;
  /** id do produto já existente (edição). */
  id?: string;
  name: string;
  price: string;
  stock: string;
  /** unidades soltas (fora de embalagem fechada) no stock inicial. */
  loose: string;
  /** unidades que saem de 1 embalagem neste sabor (vazio = padrão do produto). */
  factor: string;
  /** custo de 1 embalagem deste sabor (vazio = padrão). */
  packCost: string;
  /** stock actual (só leitura, edição). */
  currentStock?: number;
};

type Props = {
  value: VariantDraft[];
  onChange: (v: VariantDraft[]) => void;
  showInitialStock: boolean;
  defaultPrice: string;
  onRemove?: (v: VariantDraft) => void;
  /** Compra por embalagem: mostra unidades por embalagem e custo por sabor. */
  packLabel?: string;
  defaultFactor?: string;
  /** Mostra o campo de custo (ex: "1 caixa", "1 kg"). */
  costLabel?: string;
  /** Custo por unidade deste sabor (0 = desconhecido), para avisar de prejuízo. */
  costOf?: (v: VariantDraft) => number;
};

const digits = (t: string) => t.replace(/[^0-9]/g, '');
const fmt = (t: string) => (digits(t) ? formatThousands(parseInt(digits(t), 10)) : '');

export function newVariant(price = ''): VariantDraft {
  return { key: Math.random().toString(36).slice(2), name: '', price, stock: '', loose: '', factor: '', packCost: '' };
}

/** Lista de sabores/variedades: nome, preço e (para novos) stock inicial. */
export function VariantsEditor({ value, onChange, showInitialStock, defaultPrice, onRemove, packLabel, defaultFactor, costLabel, costOf }: Props) {
  const term = useVariantTerm();
  const patch = (key: string, p: Partial<VariantDraft>) => onChange(value.map((v) => (v.key === key ? { ...v, ...p } : v)));

  return (
    <View style={{ gap: 10 }}>
      {value.map((v) => {
        const f = parseFloat((v.factor || defaultFactor || '').replace(',', '.')) || 0;
        const q = parseFloat(v.stock.replace(',', '.')) || 0;
        const lo = parseFloat((v.loose || '').replace(',', '.')) || 0;
        return (
          <View key={v.key} style={styles.card}>
            <View style={styles.row}>
              <TextInput
                style={[styles.input, { flex: 1.4 }]}
                placeholder={`${term.One} (ex: ${term.example})`}
                placeholderTextColor={theme.colors.placeholder}
                value={v.name}
                onChangeText={(t) => patch(v.key, { name: t })}
              />
              <TextInput
                style={[styles.input, { flex: 1 }]}
                placeholder="Preço de venda"
                placeholderTextColor={theme.colors.placeholder}
                keyboardType="number-pad"
                value={v.price}
                onChangeText={(t) => patch(v.key, { price: fmt(t) })}
              />
              <Pressable
                hitSlop={8}
                onPress={() => (onRemove ? onRemove(v) : onChange(value.filter((x) => x.key !== v.key)))}
                style={styles.remove}
              >
                <X size={16} color={theme.colors.error} />
              </Pressable>
            </View>
            {costOf && (() => {
              const c = costOf(v);
              return c > 0 ? <PriceAdvice cost={c} price={digits(v.price) ? parseInt(digits(v.price), 10) : 0} compact onUse={(p) => patch(v.key, { price: fmt(String(p)) })} /> : null;
            })()}
            {(packLabel || costLabel || (showInitialStock && !v.id)) && (
              <View style={styles.row}>
                {packLabel ? (
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cap}>Un. por {packLabel}</Text>
                    <TextInput style={styles.input} keyboardType="decimal-pad" placeholder={defaultFactor || '0'} placeholderTextColor={theme.colors.placeholder} value={v.factor} onChangeText={(t) => patch(v.key, { factor: t.replace(/[^0-9.,]/g, '') })} />
                  </View>
                ) : null}
                {costLabel ? (
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cap}>Custo de 1 {costLabel}</Text>
                    <TextInput style={styles.input} keyboardType="number-pad" placeholder="opcional" placeholderTextColor={theme.colors.placeholder} value={v.packCost} onChangeText={(t) => patch(v.key, { packCost: digits(t) })} />
                  </View>
                ) : null}
                {showInitialStock && !v.id && (
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cap}>{packLabel ? `Nº de ${packLabel} fechadas` : 'Quantidade'}</Text>
                    <TextInput style={styles.input} keyboardType={packLabel ? 'decimal-pad' : 'number-pad'} placeholder="0" placeholderTextColor={theme.colors.placeholder} value={v.stock} onChangeText={(t) => patch(v.key, { stock: t.replace(/[^0-9.,]/g, '') })} />
                  </View>
                )}
              </View>
            )}
            {packLabel && !v.id && showInitialStock && (
              <View style={{ width: '50%' }}>
                <Text style={styles.cap}>+ unidades soltas <Text style={{ color: theme.colors.error }}>*</Text></Text>
                <TextInput style={styles.input} keyboardType="number-pad" placeholder="0" placeholderTextColor={theme.colors.placeholder} value={v.loose} onChangeText={(t) => patch(v.key, { loose: digits(t) })} />
              </View>
            )}
            {packLabel && !v.id && (q > 0 || lo > 0) && (
              <Text style={styles.cap}>
                = {Math.round(q * (f || 1) + lo)} unidades para vender{q > 0 && lo > 0 ? ` (${q} ${packLabel} fechada${q === 1 ? '' : 's'} + ${lo} soltas)` : ''}
              </Text>
            )}
            {v.id && v.currentStock !== undefined && <Text style={styles.cap}>Stock actual: {v.currentStock}</Text>}
          </View>
        );
      })}
      <Pressable style={styles.add} onPress={() => onChange([...value, newVariant(defaultPrice)])}>
        <Plus size={16} color={theme.colors.primary} />
        <Text style={styles.addText}>Adicionar {term.one}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: 6, backgroundColor: theme.colors.surfaceContainerLowest, borderRadius: 14, padding: 10, borderWidth: 1, borderColor: theme.colors.outlineVariant },
  cap: { fontSize: 11, color: theme.colors.onSurfaceVariant, marginBottom: 2 },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: 6 },
  input: {
    backgroundColor: theme.colors.surfaceContainerLow,
    borderRadius: 12,
    paddingHorizontal: 10,
    height: 44,
    fontSize: 14,
    color: theme.colors.onSurface,
  },
  stockText: { fontSize: 13, color: theme.colors.onSurfaceVariant },
  remove: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center' },
  add: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 8 },
  addText: { color: theme.colors.primary, fontWeight: '700', fontSize: 14 },
});
