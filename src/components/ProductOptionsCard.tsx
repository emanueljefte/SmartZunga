import { theme } from '@/src/constants/theme';
import type { ProductKind } from '@/src/repositories/product.repository';
import { useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';

export type ProductOptions = {
  kind: ProductKind;
  trackStock: boolean;
  groupName: string;
  purchaseLabel: string;
  purchaseFactor: string;
  /** Quanto custa 1 embalagem (opcional) → custo por unidade. */
  purchaseCost: string;
};

export const DEFAULT_PRODUCT_OPTIONS: ProductOptions = {
  kind: 'venda',
  trackStock: true,
  groupName: '',
  purchaseLabel: '',
  purchaseFactor: '',
  purchaseCost: '',
};

const KINDS: { value: ProductKind; label: string; hint: string }[] = [
  { value: 'venda', label: 'Para vender', hint: 'Aparece na venda.' },
  { value: 'insumo', label: 'Insumo', hint: 'Matéria-prima (farinha, óleo). Não se vende e não precisa de preço de venda.' },
  { value: 'complemento', label: 'Complemento', hint: 'Só se vende junto de um produto principal (muamba, sal). Preço 0 = grátis.' },
];

type Props = { value: ProductOptions; onChange: (v: ProductOptions) => void; showKind?: boolean };

/** Tipo do produto (vender / insumo / complemento) e se se conta o stock. Sempre visível. */
export function ProductOptionsCard({ value, onChange, showKind = false }: Props) {
  const set = (patch: Partial<ProductOptions>) => onChange({ ...value, ...patch });
  const hint = KINDS.find((k) => k.value === value.kind)?.hint;

  return (
    <View style={styles.card}>
      {showKind && <Text style={styles.title}>Que tipo de produto é?</Text>}
      {showKind && <View style={[styles.row, { marginTop: 10 }]}>
        {KINDS.map((k) => (
          <Pressable key={k.value} style={[styles.chip, value.kind === k.value && styles.chipActive]} onPress={() => set({ kind: k.value })}>
            <Text style={[styles.chipText, value.kind === k.value && styles.chipTextActive]}>{k.label}</Text>
          </Pressable>
        ))}
      </View>}
      {showKind && <Text style={styles.sub}>{hint}</Text>}

      <View style={[styles.switchRow, showKind && { marginTop: 14 }]}>
        <View style={{ flex: 1 }}>
          <Text style={styles.label}>Sei a quantidade em stock</Text>
          <Text style={styles.sub}>Desliga para bolinho, pipoca… (vende-se sem bloqueio nem contagem).</Text>
        </View>
        <Switch value={value.trackStock} onValueChange={(v) => set({ trackStock: v })} />
      </View>
    </View>
  );
}

const PACK_SUGGESTIONS = ['kg', 'saco', 'cartão', 'caixa', 'fardo'];

/** "Como compras?": mesma unidade ou embalagem; custo e gastos da compra (opcionais). */
export function PurchaseUnitCard({ value, onChange, unitLabel = 'unidades', unitSingular = 'unidade', uses = false, hideFactorCost = false }: Props & { unitLabel?: string; unitSingular?: string; /** true = há variedades: cada uma tem a sua conta e o seu custo. */ hideFactorCost?: boolean; /** true = insumo (usa-se, não se vende) */ uses?: boolean }) {
  const byPack = value.purchaseLabel.length > 0 || value.purchaseFactor.length > 0;
  const custom = byPack && value.purchaseLabel.trim() !== '' && !PACK_SUGGESTIONS.includes(value.purchaseLabel.trim());
  const [otherOpen, setOtherOpen] = useState(custom);
  const verb = uses ? 'uso' : 'vendo';
  const set = (patch: Partial<ProductOptions>) => onChange({ ...value, ...patch });
  const per = byPack ? value.purchaseLabel.trim() || 'embalagem' : unitSingular;
  const factor = parseFloat(value.purchaseFactor.replace(',', '.')) || 0;
  const cost = parseInt(value.purchaseCost || '0', 10);

  return (
    <View style={styles.card}>
      <Text style={styles.title}>Como compras este produto?</Text>
      <View style={[styles.row, { marginTop: 10 }]}>
        <Pressable style={[styles.chip, !byPack && styles.chipActive]} onPress={() => { setOtherOpen(false); set({ purchaseLabel: '', purchaseFactor: '' }); }}>
          <Text style={[styles.chipText, !byPack && styles.chipTextActive]}>{!byPack ? '✓ ' : ''}Compro e {verb} na mesma unidade</Text>
        </Pressable>
        <Pressable style={[styles.chip, byPack && styles.chipActive]} onPress={() => { if (!byPack) { setOtherOpen(false); set({ purchaseLabel: 'caixa' }); } }}>
          <Text style={[styles.chipText, byPack && styles.chipTextActive]}>{byPack ? '✓ ' : ''}Compro em caixa/saco e {verb} à unidade</Text>
        </Pressable>
      </View>
      {!byPack && <Text style={styles.sub}>{uses ? 'Ex: compras e usas ao kg.' : 'Ex: compras ao kg e vendes ao kg, ou compras o saco e vendes o saco.'}</Text>}

      {byPack && (
        <View style={{ gap: 10, marginTop: 12 }}>
          <View>
            <Text style={styles.label}>Em que vem? (nome da embalagem)</Text>
            <View style={styles.row}>
              {PACK_SUGGESTIONS.map((g) => {
                const on = !otherOpen && value.purchaseLabel === g;
                return (
                  <Pressable key={g} style={[styles.chip, on && styles.chipActive]} onPress={() => { setOtherOpen(false); set({ purchaseLabel: g }); }}>
                    <Text style={[styles.chipText, on && styles.chipTextActive]}>{on ? '✓ ' : ''}{g}</Text>
                  </Pressable>
                );
              })}
              <Pressable style={[styles.chip, otherOpen && styles.chipActive]} onPress={() => { setOtherOpen(true); if (PACK_SUGGESTIONS.includes(value.purchaseLabel)) set({ purchaseLabel: ' ' }); }}>
                <Text style={[styles.chipText, otherOpen && styles.chipTextActive]}>{otherOpen ? '✓ ' : ''}outro…</Text>
              </Pressable>
            </View>
            {otherOpen && (
              <TextInput
                style={[styles.input, { marginTop: 8 }]}
                value={value.purchaseLabel.trim()}
                onChangeText={(t) => set({ purchaseLabel: t.length ? t : ' ' })}
                placeholder="Nome da embalagem (ex: grade, balde)"
                placeholderTextColor={theme.colors.placeholder}
                autoFocus
              />
            )}
          </View>
          {!hideFactorCost && <View>
            <Text style={styles.label}>Quantas {unitLabel} saem de 1 {per}? <Text style={styles.required}>*</Text></Text>
            <TextInput
              style={styles.input}
              value={value.purchaseFactor}
              onChangeText={(t) => set({ purchaseFactor: t.replace(/[^0-9.,]/g, '') })}
              keyboardType="decimal-pad"
              placeholder="Ex: 40"
              placeholderTextColor={theme.colors.placeholder}
            />
            <Text style={styles.sub}>Se for diferente por sabor, ajustas na lista de sabores.</Text>
          </View>}
        </View>
      )}

      {!hideFactorCost && (<>
      <Text style={[styles.label, { marginTop: 12 }]}>Quanto pagas por 1 {per}?{' '}
        {uses ? <Text style={styles.required}>*</Text> : '(opcional)'}</Text>
      <TextInput
        style={styles.input}
        value={value.purchaseCost}
        onChangeText={(t) => set({ purchaseCost: t.replace(/[^0-9]/g, '') })}
        keyboardType="number-pad"
        placeholder="Kz — dá o custo e o lucro"
        placeholderTextColor={theme.colors.placeholder}
      />
      </>)}
      {hideFactorCost && byPack && <Text style={[styles.sub, { marginTop: 10 }]}>Quantas unidades saem de 1 {per} e quanto pagas, preenches em cada variedade.</Text>}
      {!hideFactorCost && !uses && cost > 0 && (byPack ? factor > 0 : true) && (
        <Text style={[styles.sub, { fontWeight: '700' }]}>
          Custo por {unitSingular}: {Math.round(cost / (byPack ? factor : 1)).toLocaleString('pt-AO')} Kz
        </Text>
      )}
    </View>
  );
}

/** Válido quando não usa embalagem ou quando o factor é > 0. */
export function purchaseUnitValid(o: ProductOptions) {
  const byPack = o.purchaseLabel.trim().length > 0 || o.purchaseFactor.length > 0;
  if (!byPack) return true;
  return o.purchaseLabel.trim().length > 0 && parseFloat(o.purchaseFactor.replace(',', '.')) > 0;
}

export function parseOptions(o: ProductOptions) {
  const factor = parseFloat(o.purchaseFactor.replace(',', '.'));
  const cost = parseInt(o.purchaseCost || '0', 10);
  const byPack = o.purchaseLabel.trim().length > 0 && factor > 0;
  return {
    kind: o.kind,
    trackStock: o.trackStock,
    groupName: o.kind !== 'insumo' && o.groupName.trim() ? o.groupName.trim() : null,
    purchaseLabel: o.purchaseLabel.trim() || null,
    purchaseFactor: factor > 0 ? factor : 1,
    ...(cost > 0 ? { costPrice: cost / (byPack ? factor : 1) } : {}),
  };
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: theme.colors.surfaceContainerLowest,
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
  },
  required: { color: theme.colors.error },
  title: { fontSize: 15, fontWeight: '700', color: theme.colors.onSurface },
  sub: { fontSize: 12, color: theme.colors.onSurfaceVariant, marginTop: 4 },
  label: { fontSize: 13, fontWeight: '600', color: theme.colors.onSurface, marginBottom: 6 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: theme.colors.surfaceContainerLow,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
  },
  // Seleccionado = contorno + visto (parece uma escolha); botões de acção são sólidos.
  chipActive: { backgroundColor: theme.colors.primaryContainer, borderColor: theme.colors.primary, borderWidth: 2 },
  chipText: { fontSize: 13, fontWeight: '600', color: theme.colors.onSurface },
  chipTextActive: { fontWeight: '800' },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  input: {
    backgroundColor: theme.colors.surfaceContainerLow,
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 44,
    fontSize: 14,
    color: theme.colors.onSurface,
  },
});
