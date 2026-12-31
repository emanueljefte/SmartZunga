import { useVariantTerm } from '@/src/components/VariantTermContext';
import { RecipeCandidate, RecipeEditor, RecipeValue, EMPTY_RECIPE, recipeCost } from '@/src/components/RecipeEditor';
import { PickItem, Sabor, ScopeModal, scopeText, SupplyPickerModal } from '@/src/components/SupplyPickers';
import { theme } from '@/src/constants/theme';
import { db } from '@/src/db/client';
import { ProductRepository } from '@/src/repositories/product.repository';
import { consumeCreatedSupply, markFormInProgress } from '@/src/utils/created-supply';
import { router, useFocusEffect } from 'expo-router';
import { Plus, X } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

const productRepo = new ProductRepository(db);

export type ComposeValue = {
  recipe: RecipeValue;
  addonIds: string[];
  /** Sabores onde cada complemento se vende (ausente = todos). */
  addonScope: Record<string, string[]>;
};
export const EMPTY_COMPOSE: ComposeValue = { recipe: EMPTY_RECIPE, addonIds: [], addonScope: {} };

type Comp = { id: string; name: string; salePrice: number };

/**
 * Receita ("Do que é feito?") e complementos (muamba, sal) de um produto que se faz.
 * recipeMode 'sei' = sei quantos saem; 'leva' = só o que se gasta numa leva.
 */
export function ProductComposeCard({
  value,
  onChange,
  recipeMode = 'sei',
  unitLabel,
  sabores = [],
  onUnitCost,
}: {
  value: ComposeValue;
  onChange: (v: ComposeValue) => void;
  recipeMode?: 'sei' | 'leva';
  unitLabel?: string;
  sabores?: Sabor[];
  /** Custo estimado de 1 unidade (só 'sei'), para avisar de prejuízo. */
  onUnitCost?: (cost: number) => void;
}) {
  const [candidates, setCandidates] = useState<RecipeCandidate[]>([]);
  const [comps, setComps] = useState<Comp[]>([]);
  const [picking, setPicking] = useState(false);
  const [scopeFor, setScopeFor] = useState<string | null>(null);
  const many = sabores.length > 1;
  const term = useVariantTerm();

  const load = useCallback(async () => {
    const all = await productRepo.findAllWithStockAndCategory();
    setCandidates(all.filter((p) => p.kind === 'insumo').map((p) => ({ id: p.id, name: p.name, unit: p.unit, kind: p.kind, stock: p.stock, costPrice: p.costPrice })));
    setComps(all.filter((p) => p.kind === 'complemento').map((p) => ({ id: p.id, name: p.name, salePrice: p.salePrice })));
  }, []);

  // Ao voltar de "Novo complemento": liga-o já e pergunta em que sabores.
  useFocusEffect(
    useCallback(() => {
      load();
      const c = consumeCreatedSupply('complemento');
      if (!c) return;
      onChange({ ...value, addonIds: value.addonIds.includes(c.id) ? value.addonIds : [...value.addonIds, c.id] });
      if (many) setScopeFor(c.id);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [load, value, many])
  );

  const unitCost = recipeMode === 'sei' ? recipeCost(value.recipe, candidates).perUnit : 0;
  useEffect(() => {
    onUnitCost?.(unitCost);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unitCost]);

  const toggleAddon = (id: string) => {
    if (value.addonIds.includes(id)) {
      const { [id]: _x, ...addonScope } = value.addonScope;
      onChange({ ...value, addonIds: value.addonIds.filter((x) => x !== id), addonScope });
    } else {
      onChange({ ...value, addonIds: [...value.addonIds, id] });
      if (many) setScopeFor(id);
    }
  };

  const items: PickItem[] = comps.map((c) => ({ id: c.id, name: c.name, sub: c.salePrice > 0 ? `${c.salePrice} Kz` : 'grátis' }));
  const nameOf = (id: string) => comps.find((c) => c.id === id)?.name ?? '…';

  return (
    <View style={{ gap: 14 }}>
      <View style={styles.card}>
        <Text style={styles.title}>{recipeMode === 'sei' ? 'Do que é feito?' : 'Insumos que usas'}</Text>
        <Text style={styles.sub}>
          {recipeMode === 'sei'
            ? 'Serve para calcular o custo de cada unidade.'
            : 'Só os insumos (farinha, óleo…). Quando começares uma leva, já vem preenchido.'}
        </Text>
        <View style={{ marginTop: 12 }}>
          <RecipeEditor candidates={candidates} value={value.recipe} onChange={(recipe) => onChange({ ...value, recipe })} onCreated={load} unitLabel={unitLabel} mode={recipeMode} sabores={sabores} />
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.title}>Complementos (opcional)</Text>
        <Text style={styles.sub}>Muamba (paga), sal (grátis)… vendem-se junto deste produto.</Text>
        <View style={{ marginTop: 8, gap: 6 }}>
          {value.addonIds.map((id) => (
            <View key={id}>
              <View style={styles.line}>
                <Text style={[styles.name, { flex: 1 }]}>{nameOf(id)}</Text>
                <Pressable hitSlop={8} onPress={() => toggleAddon(id)}><X size={16} color={theme.colors.error} /></Pressable>
              </View>
              {many && (
                <Pressable onPress={() => setScopeFor(id)}>
                  <Text style={styles.scope}>Vende-se com: {scopeText(value.addonScope[id], sabores, term.todos)}  ›</Text>
                </Pressable>
              )}
            </View>
          ))}
          <Pressable style={styles.addBtn} onPress={() => setPicking(true)}>
            <Plus size={16} color={theme.colors.primary} />
            <Text style={styles.addText}>{value.addonIds.length === 0 ? 'Escolher complementos' : 'Adicionar / tirar complementos'}</Text>
          </Pressable>
        </View>
      </View>

      <SupplyPickerModal
        visible={picking}
        onClose={() => setPicking(false)}
        title="Complementos"
        items={items}
        selected={value.addonIds}
        onToggle={toggleAddon}
        onCreate={() => { markFormInProgress(); router.push({ pathname: '/(tabs)/estoque/insumo-novo', params: { kind: 'complemento' } }); }}
        createLabel="Criar complemento novo"
        emptyText="Ainda não tens complementos. Cria o primeiro."
      />
      <ScopeModal
        visible={!!scopeFor}
        onClose={() => setScopeFor(null)}
        title={scopeFor ? nameOf(scopeFor) : ''}
        sabores={sabores}
        value={scopeFor ? value.addonScope[scopeFor] : undefined}
        onChange={(v) => {
          if (!scopeFor) return;
          const addonScope = { ...value.addonScope };
          if (v) addonScope[scopeFor] = v;
          else delete addonScope[scopeFor];
          onChange({ ...value, addonScope });
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: theme.colors.surfaceContainerLowest, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: theme.colors.outlineVariant },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { fontSize: 15, fontWeight: '700', color: theme.colors.onSurface },
  sub: { fontSize: 12, color: theme.colors.onSurfaceVariant, marginTop: 2 },
  name: { fontSize: 14, fontWeight: '600', color: theme.colors.onSurface },
  scope: { fontSize: 12, fontWeight: '600', color: theme.colors.primary, marginTop: 2 },
  addBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 8 },
  addText: { color: theme.colors.primary, fontWeight: '700', fontSize: 14 },
});
