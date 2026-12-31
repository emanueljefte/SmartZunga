import { AppAlertModal } from '@/src/components/AppAlertModal';
import { CenteredModal } from '@/src/components/CenteredModal';
import { itemsToRecipe, listUsed, RecipeCandidate, RecipeEditor, RecipeValue, recipeToItems, EMPTY_RECIPE } from '@/src/components/RecipeEditor';
import { theme } from '@/src/constants/theme';
import { getUnitSuffix } from '@/src/constants/unit-labels';
import { db } from '@/src/db/client';
import { roundQty } from '@/src/db/stock';
import { InsufficientStockError, InventoryRepository } from '@/src/repositories/inventory.repository';
import { ProductRelationsRepository } from '@/src/repositories/product-relations.repository';
import { ProductRepository } from '@/src/repositories/product.repository';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

const productRepo = new ProductRepository(db);
const inventoryRepo = new InventoryRepository(db);
const relationsRepo = new ProductRelationsRepository(db);

type Full = Awaited<ReturnType<ProductRepository['findAllWithStockAndCategory']>>[number];
type Recipe = Awaited<ReturnType<InventoryRepository['getRecipe']>>;
type ModalKind = 'recipe' | 'produce' | 'addons' | null;

type Props = {
  productId: string;
  /** Recarrega o ecrã pai (stock, custo…). */
  onChanged: () => void;
  /** Sobe cada vez que o botão "Fiz mais" do ecrã pai é tocado. */
  produceSignal?: number;
};

const num = (s: string) => parseFloat(s.replace(',', '.')) || 0;

/**
 * Parte da ficha que depende do tipo de produto:
 *  - insumo: onde é usado
 *  - "faço e sei quantos saem": receita + produção + complementos
 *  - "faço e não sei": complementos (as levas estão noutro cartão)
 *  - "compro e revendo": nada (não precisa de receita nem complementos)
 */
export function ProductProductionSection({ productId, onChanged, produceSignal = 0 }: Props) {
  const [all, setAll] = useState<Full[]>([]);
  const [recipe, setRecipe] = useState<Recipe>([]);
  const [addons, setAddons] = useState<{ addonId: string; name: string }[]>([]);
  const [usedBy, setUsedBy] = useState<{ id: string; name: string }[]>([]);
  const [modal, setModal] = useState<ModalKind>(null);
  const [alertCfg, setAlertCfg] = useState<{ title: string; message: string; type: 'warning' | 'danger' } | null>(null);
  const [recipeValue, setRecipeValue] = useState<RecipeValue>(EMPTY_RECIPE);
  const [selectedAddons, setSelectedAddons] = useState<Set<string>>(new Set());
  const [qty, setQty] = useState('');
  const [busy, setBusy] = useState(false);

  const product = all.find((p) => p.id === productId);

  const load = useCallback(async () => {
    const [list, r, a, u] = await Promise.all([
      productRepo.findAllWithStockAndCategory(),
      inventoryRepo.getRecipe(productId),
      relationsRepo.getAddons(productId),
      relationsRepo.getProductsUsingIngredient(productId),
    ]);
    setAll(list);
    setRecipe(r);
    setAddons(a.map((x) => ({ addonId: x.addonId, name: x.name })));
    setUsedBy(u);
  }, [productId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  // "Fiz mais" no ecrã pai → abre a janela de produção (ou da receita, se ainda não há).
  useEffect(() => {
    if (produceSignal > 0) {
      if (recipe.length > 0) setModal('produce');
      else openRecipe();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [produceSignal]);

  if (!product) return null;
  const full = product;
  const candidates: RecipeCandidate[] = all
    .filter((p) => p.id !== productId && p.kind === 'insumo')
    .map((p) => ({ id: p.id, name: p.groupName ? `${p.groupName} ${p.name}` : p.name, unit: p.unit, kind: p.kind, stock: p.stock, costPrice: p.costPrice }));
  const unitCost = recipe.reduce((s, r) => s + r.quantityPerUnit * (r.costPrice ?? 0), 0);
  const complementos = all.filter((p) => p.kind === 'complemento');
  const isInsumo = full.kind === 'insumo';
  const makesIt = full.kind === 'venda' && full.howMade === 'faco_sei';
  const levas = full.kind === 'venda' && full.howMade === 'faco_nao_sei';

  function close() {
    setModal(null);
    setQty('');
    setBusy(false);
  }

  function openRecipe() {
    setRecipeValue(
      levas
        ? { makes: '', used: Object.fromEntries(recipe.map((r) => [r.ingredientId, String(r.quantityPerUnit)])) }
        : itemsToRecipe(recipe.map((r) => ({ ingredientId: r.ingredientId, quantityPerUnit: r.quantityPerUnit })))
    );
    setModal('recipe');
  }

  async function saveRecipe() {
    const items = recipeToItems(recipeValue, { perLeva: levas });
    setBusy(true);
    try {
      await relationsRepo.setRecipe(productId, items);
      if (!levas) {
        const cost = await inventoryRepo.estimateUnitCost(productId);
        if (cost && cost > 0) await productRepo.update(productId, { costPrice: cost });
      }
      close();
      await load();
      onChanged();
    } finally {
      setBusy(false);
    }
  }

  async function runProduce() {
    const units = num(qty);
    if (!(units > 0)) return;
    setBusy(true);
    try {
      await inventoryRepo.produce(productId, units);
      close();
      await load();
      onChanged();
    } catch (e) {
      setBusy(false);
      if (e instanceof InsufficientStockError) {
        setAlertCfg({ type: 'warning', title: 'Falta insumo', message: `${e.productName}: tens ${roundQty(e.available)} e precisas de ${roundQty(e.requested)}. Compra mais primeiro.` });
      } else {
        setAlertCfg({ type: 'danger', title: 'Erro', message: e instanceof Error ? e.message : 'Não foi possível registar.' });
      }
    }
  }

  async function saveAddons() {
    await relationsRepo.setAddons(productId, [...selectedAddons]);
    close();
    await load();
  }

  return (
    <>
      {/* Insumo: onde é usado */}
      {isInsumo && (
        <View style={styles.card}>
          <Text style={styles.title}>Insumo</Text>
          <Text style={styles.sub}>
            Custo médio: {full.costPrice ? `${Math.round(full.costPrice * 100) / 100} Kz / ${getUnitSuffix(full.unit, 1)}` : 'ainda sem compras'}. Cada vez que
            compras, o custo médio atualiza (serve para vários produtos).
          </Text>
          <Text style={styles.label}>Usado em</Text>
          {usedBy.length === 0 ? <Text style={styles.sub}>Nenhum produto usa este insumo ainda.</Text> : usedBy.map((u) => <Text key={u.id} style={styles.item}>• {u.name}</Text>)}
        </View>
      )}

      {/* Receita: só para quem faz e sabe quantos saem */}
      {makesIt && (
        <View style={styles.card}>
          <View style={styles.headerRow}>
            <Text style={styles.title}>Do que é feito</Text>
            <Pressable style={styles.smallBtn} onPress={openRecipe}>
              <Text style={styles.smallBtnText}>{recipe.length ? 'Editar' : 'Definir'}</Text>
            </Pressable>
          </View>
          {recipe.length === 0 ? (
            <Text style={styles.sub}>Diz os insumos que gastas e quantos produtos saem. Assim a app calcula o custo e desconta o insumo quando fazes mais.</Text>
          ) : (
            <>
              {(() => {
                const rv = itemsToRecipe(recipe.map((r) => ({ ingredientId: r.ingredientId, quantityPerUnit: r.quantityPerUnit })));
                const n = Number(rv.makes) || 1;
                return (
                  <Text style={styles.item}>
                    Para fazer {n} {getUnitSuffix(full.unit, n)} gastas {listUsed(recipe.map((r) => ({ name: r.name, qty: roundQty(r.quantityPerUnit * n), unit: r.unit })))}.
                  </Text>
                );
              })()}
              <Text style={styles.sub}>Custo estimado por unidade: {Math.round(unitCost * 100) / 100} Kz</Text>
            </>
          )}
        </View>
      )}

      {/* Complementos: para quem faz o produto */}
      {(makesIt || levas) && (
        <View style={styles.card}>
          <View style={styles.headerRow}>
            <Text style={styles.title}>Complementos</Text>
            <Pressable
              style={styles.smallBtn}
              onPress={() => {
                setSelectedAddons(new Set(addons.map((a) => a.addonId)));
                setModal('addons');
              }}
            >
              <Text style={styles.smallBtnText}>Escolher</Text>
            </Pressable>
          </View>
          {addons.length === 0 ? (
            <Text style={styles.sub}>Ex: muamba (paga) ou sal (grátis) que só se vendem junto deste produto.</Text>
          ) : (
            addons.map((a) => <Text key={a.addonId} style={styles.item}>• {a.name}</Text>)
          )}
        </View>
      )}

      {/* Modais */}
      <CenteredModal visible={modal === 'recipe'} onClose={close}>
        <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <Text style={styles.modalTitle}>Do que é feito {full.name}?</Text>
          <RecipeEditor candidates={candidates} value={recipeValue} onChange={setRecipeValue} onCreated={load} unitLabel={getUnitSuffix(full.unit, 2)} mode={levas ? 'leva' : 'sei'} onCreate={() => { close(); router.push({ pathname: '/(tabs)/estoque/insumo-novo', params: { kind: 'insumo' } }); }} />
          <View style={styles.actions}>
            <Pressable style={styles.cancel} onPress={close}>
              <Text style={styles.cancelText}>Cancelar</Text>
            </Pressable>
            <Pressable style={[styles.confirm, busy && { opacity: 0.6 }]} disabled={busy} onPress={saveRecipe}>
              <Text style={styles.confirmText}>Guardar</Text>
            </Pressable>
          </View>
        </ScrollView>
      </CenteredModal>

      <CenteredModal visible={modal === 'produce'} onClose={close}>
        <Text style={styles.modalTitle}>Quantos {full.name} fizeste?</Text>
        <Text style={styles.sub}>A app desconta os insumos da receita e soma ao stock.</Text>
        <TextInput style={styles.input} keyboardType="decimal-pad" placeholder="Ex: 50" placeholderTextColor={theme.colors.placeholder} value={qty} onChangeText={(t) => setQty(t.replace(/[^0-9.,]/g, ''))} autoFocus />
        {num(qty) > 0 &&
          recipe.map((r) => (
            <Text key={r.id} style={styles.item}>
              • gasta {roundQty(r.quantityPerUnit * num(qty))} {getUnitSuffix(r.unit, r.quantityPerUnit * num(qty))} de {r.name}
            </Text>
          ))}
        <View style={styles.actions}>
          <Pressable style={styles.cancel} onPress={close}>
            <Text style={styles.cancelText}>Cancelar</Text>
          </Pressable>
          <Pressable style={[styles.confirm, (!(num(qty) > 0) || busy) && { opacity: 0.5 }]} disabled={!(num(qty) > 0) || busy} onPress={runProduce}>
            <Text style={styles.confirmText}>Registar</Text>
          </Pressable>
        </View>
      </CenteredModal>

      <CenteredModal visible={modal === 'addons'} onClose={close}>
        <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <Text style={styles.modalTitle}>Complementos de {full.name}</Text>
          {complementos.length === 0 ? (
            <Text style={styles.sub}>Ainda não tens complementos. Cria-os no Estoque, na aba Complementos.</Text>
          ) : (
            <View style={styles.chips}>
              {complementos.map((c) => {
                const on = selectedAddons.has(c.id);
                return (
                  <Pressable
                    key={c.id}
                    style={[styles.chip, on && styles.chipOn]}
                    onPress={() =>
                      setSelectedAddons((prev) => {
                        const next = new Set(prev);
                        on ? next.delete(c.id) : next.add(c.id);
                        return next;
                      })
                    }
                  >
                    <Text style={[styles.chipText, on && styles.chipTextOn]}>
                      {c.name} · {c.salePrice > 0 ? `${c.salePrice.toLocaleString('pt-AO')} Kz` : 'grátis'}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          )}
          <View style={styles.actions}>
            <Pressable style={styles.cancel} onPress={close}>
              <Text style={styles.cancelText}>Cancelar</Text>
            </Pressable>
            <Pressable style={styles.confirm} onPress={saveAddons}>
              <Text style={styles.confirmText}>Guardar</Text>
            </Pressable>
          </View>
        </ScrollView>
      </CenteredModal>
      <AppAlertModal
        visible={!!alertCfg}
        type={alertCfg?.type}
        title={alertCfg?.title ?? ''}
        message={alertCfg?.message ?? ''}
        onConfirm={() => setAlertCfg(null)}
        onCancel={() => setAlertCfg(null)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: theme.colors.surfaceContainerLowest,
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
    gap: 6,
  },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 15, fontWeight: '700', color: theme.colors.onSurface },
  sub: { fontSize: 12, color: theme.colors.onSurfaceVariant },
  label: { fontSize: 13, fontWeight: '600', color: theme.colors.onSurface, marginTop: 6 },
  bold: { fontWeight: '800' },
  item: { fontSize: 13, color: theme.colors.onSurface },
  smallBtn: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 10, backgroundColor: theme.colors.surfaceContainerLow },
  smallBtnText: { fontSize: 13, fontWeight: '700', color: theme.colors.primary },
  primaryBtn: { marginTop: 8, backgroundColor: theme.colors.primary, borderRadius: 12, paddingVertical: 12, alignItems: 'center' },
  primaryBtnText: { color: theme.colors.onPrimary, fontWeight: '700', fontSize: 14 },
  modalTitle: { fontSize: 16, fontWeight: '700', color: theme.colors.onSurface, marginBottom: 8 },
  input: { backgroundColor: theme.colors.surfaceContainerLow, borderRadius: 12, paddingHorizontal: 14, height: 44, fontSize: 15, color: theme.colors.onSurface, marginTop: 6 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginVertical: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, backgroundColor: theme.colors.surfaceContainerLow, borderWidth: 1, borderColor: theme.colors.outlineVariant },
  chipOn: { backgroundColor: theme.colors.primary, borderColor: theme.colors.primary },
  chipText: { fontSize: 13, fontWeight: '600', color: theme.colors.onSurface },
  chipTextOn: { color: theme.colors.onPrimary },
  recipeRow: { marginTop: 8 },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 16 },
  cancel: { flex: 1, backgroundColor: theme.colors.surfaceContainerLow, borderRadius: 12, paddingVertical: 12, alignItems: 'center' },
  cancelText: { fontSize: 14, fontWeight: '600', color: theme.colors.onSurfaceVariant },
  confirm: { flex: 1, backgroundColor: theme.colors.primary, borderRadius: 12, paddingVertical: 12, alignItems: 'center' },
  confirmText: { fontSize: 14, fontWeight: '700', color: theme.colors.onPrimary },
});
