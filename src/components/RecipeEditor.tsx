import { useVariantTerm } from '@/src/components/VariantTermContext';
import { theme } from '@/src/constants/theme';
import { getUnitSuffix } from '@/src/constants/unit-labels';
import { PickItem, Sabor, ScopeModal, scopeText, SupplyPickerModal } from '@/src/components/SupplyPickers';
import { consumeCreatedSupply, markFormInProgress } from '@/src/utils/created-supply';
import { router, useFocusEffect } from 'expo-router';
import { Plus, X } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

export type RecipeCandidate = { id: string; name: string; unit: string; kind: string; stock: number; costPrice?: number | null };

export type RecipeValue = {
  /** Quantos produtos saem numa leva (ex: 50). */
  makes: string;
  /** Quanto se gasta de cada insumo nessa leva. */
  used: Record<string, string>;
  /** Sabores onde cada insumo se usa (ausente = todos). */
  scope?: Record<string, string[]>;
};

export const EMPTY_RECIPE: RecipeValue = { makes: '', used: {} };
const num = (t: string) => parseFloat((t || '').replace(',', '.')) || 0;

/** "3 kg de Farinha e 20 unidades de Ovos" */
export function listUsed(lines: { name: string; qty: number; unit: string }[]) {
  const parts = lines.map((l) => `${Math.round(l.qty * 1000) / 1000} ${getUnitSuffix(l.unit, l.qty)} de ${l.name}`);
  if (parts.length <= 1) return parts.join('');
  return `${parts.slice(0, -1).join(', ')} e ${parts[parts.length - 1]}`;
}

/** Custo de uma leva e (se souber quantos saem) de cada unidade, a partir dos custos médios dos insumos. */
export function recipeCost(v: RecipeValue, candidates: RecipeCandidate[]) {
  let total = 0;
  let missing = false;
  for (const [id, u] of Object.entries(v.used)) {
    const q = num(u);
    if (!(q > 0)) continue;
    const c = candidates.find((x) => x.id === id)?.costPrice;
    if (c && c > 0) total += q * c;
    else missing = true;
  }
  const makes = num(v.makes);
  return { total, perUnit: makes > 0 ? total / makes : 0, missing };
}

/**
 * Converte "gasto numa leva" em "quantidade por unidade" (o que a base de dados guarda).
 * perLeva (faço e não sei quantos saem): guarda a quantidade por leva tal como está.
 * sabor: se o insumo é só de alguns sabores, assume leva repartida por igual entre os sabores.
 */
export function recipeToItems(v: RecipeValue, opts?: { perLeva?: boolean; saborKey?: string; saborCount?: number }) {
  const makes = opts?.perLeva ? 1 : num(v.makes);
  if (!(makes > 0)) return [];
  const out: { ingredientId: string; quantityPerUnit: number }[] = [];
  for (const [ingredientId, u] of Object.entries(v.used)) {
    let share = 1;
    const sel = v.scope?.[ingredientId];
    if (sel && opts?.saborKey && opts.saborCount && opts.saborCount > 1) {
      if (!sel.includes(opts.saborKey)) continue;
      share = opts.perLeva ? 1 : sel.length / opts.saborCount;
    }
    const q = num(u) / (makes * share);
    if (q > 0 && isFinite(q)) out.push({ ingredientId, quantityPerUnit: q });
  }
  return out;
}

/** Converte a receita guardada (por unidade) numa leva inteira legível. */
export function itemsToRecipe(items: { ingredientId: string; quantityPerUnit: number }[]): RecipeValue {
  if (items.length === 0) return EMPTY_RECIPE;
  const maxQ = Math.max(...items.map((i) => i.quantityPerUnit));
  const makes = maxQ < 1 ? Math.round(1 / maxQ) : 1;
  const used: Record<string, string> = {};
  for (const i of items) used[i.ingredientId] = String(Math.round(i.quantityPerUnit * makes * 1000) / 1000);
  return { makes: String(makes), used };
}

type Props = {
  /** Só insumos. */
  candidates: RecipeCandidate[];
  value: RecipeValue;
  onChange: (v: RecipeValue) => void;
  /** Depois de criar um insumo novo, recarrega a lista no ecrã pai. */
  onCreated?: () => void | Promise<void>;
  unitLabel?: string;
  /** 'sei' = quantas unidades saem de uma leva; 'leva' = só o que se gasta numa leva. */
  mode?: 'sei' | 'leva';
  /** Sabores do produto (para dizer em quais cada insumo se usa). */
  sabores?: Sabor[];
  /** Como criar um insumo novo (por omissão abre a tela "Novo insumo"). */
  onCreate?: () => void;
};

export function openNewInsumo() {
  markFormInProgress();
  router.push({ pathname: '/(tabs)/estoque/insumo-novo', params: { kind: 'insumo' } });
}

/**
 * "Do que é feito?" — 1) escolhe os insumos (lista num modal, não ocupa o ecrã);
 * 2) diz quanto gasta de cada um; 3) se há sabores, em quais cada um se usa.
 */
export function RecipeEditor({ candidates, value, onChange, onCreated, unitLabel = 'unidades', mode = 'sei', sabores = [], onCreate }: Props) {
  const [picking, setPicking] = useState(false);
  const [scopeFor, setScopeFor] = useState<string | null>(null);
  const [extraNames, setExtraNames] = useState<Record<string, string>>({});
  const many = sabores.length > 1;
  const term = useVariantTerm();
  const ids = Object.keys(value.used);
  const nameOf = (id: string) => candidates.find((c) => c.id === id)?.name ?? extraNames[id] ?? '…';
  const byId = (id: string) => candidates.find((c) => c.id === id);

  // Voltou de "Novo insumo": junta-o à receita e (se há sabores) pergunta onde se usa.
  useFocusEffect(
    useCallback(() => {
      const c = consumeCreatedSupply('insumo');
      if (!c) return;
      setExtraNames((m) => ({ ...m, [c.id]: c.name }));
      onChange({ ...value, used: { ...value.used, [c.id]: '' } });
      Promise.resolve(onCreated?.());
      if (many) setScopeFor(c.id);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [value, many])
  );

  const setUsed = (id: string, t: string) => onChange({ ...value, used: { ...value.used, [id]: t.replace(/[^0-9.,]/g, '') } });
  const toggle = (id: string) => {
    if (id in value.used) {
      const { [id]: _u, ...used } = value.used;
      const { [id]: _s, ...scope } = value.scope ?? {};
      onChange({ ...value, used, scope });
    } else {
      onChange({ ...value, used: { ...value.used, [id]: '' } });
      if (many) setScopeFor(id);
    }
  };

  const items: PickItem[] = candidates.map((c) => ({ id: c.id, name: c.name, sub: `tens ${c.stock} ${getUnitSuffix(c.unit, c.stock)}` }));
  const step = mode === 'sei';
  const usedLines = ids
    .filter((id) => num(value.used[id]) > 0)
    .map((id) => ({ name: nameOf(id), qty: num(value.used[id]), unit: byId(id)?.unit ?? 'unidade' }));
  const cost = recipeCost(value, candidates);
  const makesN = num(value.makes);

  return (
    <View style={{ gap: 6 }}>
      {step && (
        <>
          <Text style={styles.label}>1. Numa leva, quantos {unitLabel} saem{many ? ` no total (${term.todos} juntos)` : ''}?</Text>
          <TextInput
            style={[styles.input, { width: '100%', textAlign: 'left' }]}
            keyboardType="decimal-pad"
            placeholder="Ex: 50"
            placeholderTextColor={theme.colors.placeholder}
            value={value.makes}
            onChangeText={(t) => onChange({ ...value, makes: t.replace(/[^0-9.,]/g, '') })}
          />
        </>
      )}

      <Text style={[styles.label, step && { marginTop: 10 }]}>{step ? '2. ' : ''}{mode === 'leva' ? 'O que costumas gastar numa leva?' : 'Que insumos gastas numa leva?'}</Text>
      {ids.length === 0 && <Text style={styles.cap}>Ainda não escolheste nenhum insumo.</Text>}
      {ids.map((id) => {
        const c = byId(id);
        return (
          <View key={id} style={styles.item}>
            <View style={styles.row}>
              <View style={{ flex: 1 }}>
                <Text style={styles.name}>{nameOf(id)}</Text>
                {c && <Text style={styles.cap}>tens {c.stock} {getUnitSuffix(c.unit, c.stock)}</Text>}
              </View>
              <TextInput
                style={styles.input}
                keyboardType="decimal-pad"
                placeholder="0"
                placeholderTextColor={theme.colors.placeholder}
                value={value.used[id] ?? ''}
                onChangeText={(t) => setUsed(id, t)}
              />
              <Text style={styles.unit}>{c ? getUnitSuffix(c.unit, 2) : ''}</Text>
              <Pressable hitSlop={8} onPress={() => toggle(id)}><X size={16} color={theme.colors.error} /></Pressable>
            </View>
            {many && (
              <Pressable onPress={() => setScopeFor(id)}>
                <Text style={styles.scope}>Usado em: {scopeText(value.scope?.[id], sabores)}  ›</Text>
              </Pressable>
            )}
          </View>
        );
      })}

      {usedLines.length > 0 && (step ? makesN > 0 : true) && (
        <View style={styles.summary}>
          <Text style={styles.summaryText}>
            {step
              ? `Para fazer ${makesN} ${unitLabel} gastas ${listUsed(usedLines)}.`
              : `Numa leva costumas gastar ${listUsed(usedLines)}.`}
            {cost.total > 0 ? (step && cost.perUnit > 0 ? ` Cada unidade fica em cerca de ${Math.round(cost.perUnit).toLocaleString('pt-AO')} Kz.` : ` Custa cerca de ${Math.round(cost.total).toLocaleString('pt-AO')} Kz.`) : ''}
            {cost.missing ? ' (Há insumos sem custo: faltam compras.)' : ''}
          </Text>
        </View>
      )}

      <Pressable style={styles.addBtn} onPress={() => setPicking(true)}>
        <Plus size={16} color={theme.colors.primary} />
        <Text style={styles.addText}>{ids.length === 0 ? 'Escolher insumos' : 'Adicionar / tirar insumos'}</Text>
      </Pressable>

      <SupplyPickerModal
        visible={picking}
        onClose={() => setPicking(false)}
        title="Insumos"
        items={items}
        selected={ids}
        onToggle={toggle}
        onCreate={onCreate ?? openNewInsumo}
        createLabel="Criar insumo novo"
        emptyText="Ainda não tens insumos. Cria o primeiro."
      />
      <ScopeModal
        visible={!!scopeFor}
        onClose={() => setScopeFor(null)}
        title={scopeFor ? nameOf(scopeFor) : ''}
        sabores={sabores}
        value={scopeFor ? value.scope?.[scopeFor] : undefined}
        onChange={(v) => {
          if (!scopeFor) return;
          const scope = { ...(value.scope ?? {}) };
          if (v) scope[scopeFor] = v;
          else delete scope[scopeFor];
          onChange({ ...value, scope });
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: 13, fontWeight: '700', color: theme.colors.onSurface },
  cap: { fontSize: 12, color: theme.colors.onSurfaceVariant },
  item: { paddingVertical: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  name: { fontSize: 14, fontWeight: '600', color: theme.colors.onSurface },
  scope: { fontSize: 12, fontWeight: '600', color: theme.colors.primary, marginTop: 2 },
  input: { width: 84, height: 42, borderRadius: 12, backgroundColor: theme.colors.surfaceContainerLow, paddingHorizontal: 10, textAlign: 'center', color: theme.colors.onSurface, fontSize: 14 },
  unit: { width: 40, fontSize: 12, color: theme.colors.onSurfaceVariant },
  summary: { marginTop: 8, padding: 12, borderRadius: 12, backgroundColor: theme.colors.primaryContainer },
  summaryText: { fontSize: 13, fontWeight: '600', color: theme.colors.onSurface, lineHeight: 19 },
  addBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 10 },
  addText: { color: theme.colors.primary, fontWeight: '700', fontSize: 14 },
});
