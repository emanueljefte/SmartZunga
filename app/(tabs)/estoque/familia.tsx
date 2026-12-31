import { formatThousands, parseThousands } from '@/src/utils/number-format';
import { ScreenHeader } from '@/src/components/ScreenHeader';
import { EMPTY_COMPOSE, ComposeValue, ProductComposeCard } from '@/src/components/ProductComposeCard';
import { itemsToRecipe, recipeToItems } from '@/src/components/RecipeEditor';
import { VariantTermProvider } from '@/src/components/VariantTermContext';
import { getVariantTerm, termText } from '@/src/constants/variant-terms';
import { VariantDraft, VariantsEditor } from '@/src/components/VariantsEditor';
import { theme } from '@/src/constants/theme';
import { db } from '@/src/db/client';
import { InventoryRepository } from '@/src/repositories/inventory.repository';
import { getAllCategories } from '@/src/repositories/product-category.repository';
import { ProductRelationsRepository } from '@/src/repositories/product-relations.repository';
import { ProductRepository } from '@/src/repositories/product.repository';
import { leaveToCaller } from '@/src/utils/navigation';
import { randomUUID } from 'expo-crypto';
import { useLocalSearchParams } from 'expo-router';
import { Plus, X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

const productRepo = new ProductRepository(db);
const inventoryRepo = new InventoryRepository(db);
const relationsRepo = new ProductRelationsRepository(db);

type Row = {
  key: string;
  id?: string;
  name: string;
  price: string;
  cost: string;
  stock: string; // só para sabores novos (unidades)
  currentStock?: number;
  /** unidades por embalagem deste sabor (1 se não se compra por embalagem). */
  factor: number;
  addons: string[];
};
type Comp = { id: string; name: string };

const digits = (t: string) => t.replace(/[^0-9]/g, '');
const fmt = (t: string) => (digits(t) ? formatThousands(parseInt(digits(t), 10)) : '');
const int = (t: string) => parseInt(digits(t) || '0', 10);

/**
 * Gerir sabores: um só sítio para ver, adicionar, tirar e acertar preço, custo
 * e complementos de CADA sabor de uma família (ex: Gasosa).
 */
export default function GerirSabores() {
  const { groupName: groupParam, productId, base } = useLocalSearchParams<{ groupName?: string; productId?: string; base?: string }>();
  const insets = useSafeAreaInsets();
  const [family, setFamily] = useState(groupParam ?? '');
  const [rows, setRows] = useState<Row[]>([]);
  const [removed, setRemoved] = useState<string[]>([]);
  const [comps, setComps] = useState<Comp[]>([]);
  const [template, setTemplate] = useState<any>(null);
  const [drafts, setDrafts] = useState<VariantDraft[]>([]);
  const [catName, setCatName] = useState('');
  const [compose, setCompose] = useState<ComposeValue>(EMPTY_COMPOSE);
  const [recipeUnit, setRecipeUnit] = useState(0);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      const all = await productRepo.findAllWithStockAndCategory();
      setComps(all.filter((p) => p.kind === 'complemento').map((p) => ({ id: p.id, name: p.name })));
      let members = productId ? all.filter((p) => p.id === productId) : all.filter((p) => p.groupName === groupParam && p.kind === 'venda');
      // Vindo do Editar: o produto em edição entra sempre (mesmo que o nome da família ainda não esteja gravado).
      if (!productId && base && !members.some((p) => p.id === base)) {
        const b = all.find((p) => p.id === base);
        if (b) members = [b, ...members];
      }
      if (productId && members[0]) setFamily(members[0].name);
      const mapped: Row[] = [];
      for (const m of members) {
        const addons = await relationsRepo.getAddons(m.id);
        mapped.push({
          key: m.id,
          id: m.id,
          name: productId ? '' : m.name,
          price: m.salePrice ? formatThousands(m.salePrice) : '',
          cost: m.costPrice ? String(Math.round(m.costPrice * (m.howMade === 'revenda' && m.purchaseLabel && m.purchaseFactor > 1 ? m.purchaseFactor : 1))) : '',
          factor: m.purchaseFactor > 1 ? m.purchaseFactor : 1,
          stock: '',
          currentStock: m.stock,
          addons: addons.map((a) => a.addonId),
        });
      }
      setRows(mapped);
      if (members[0]) {
        const t = await productRepo.findById(members[0].id);
        setTemplate(t);
        const cats: any[] = await getAllCategories().catch(() => []);
        setCatName(cats.find((c) => c.id === t?.categoryId)?.name ?? '');
        // Os sabores novos começam com a receita e os complementos do produto base, mas podes mudar por sabor.
        if (t && t.howMade !== 'revenda') {
          const rec = (await inventoryRepo.getRecipe(t.id)).map((r) => ({ ingredientId: r.ingredientId, quantityPerUnit: r.quantityPerUnit }));
          const ads = (await relationsRepo.getAddons(t.id)).map((a) => a.addonId);
          setCompose({
            recipe: t.howMade === 'faco_nao_sei'
              ? { makes: '', used: Object.fromEntries(rec.map((r) => [r.ingredientId, String(r.quantityPerUnit)])) }
              : itemsToRecipe(rec),
            addonIds: ads,
            addonScope: {},
          });
        }
      }
    })();
  }, [groupParam, productId]);

  const patch = (key: string, p: Partial<Row>) => setRows((l) => l.map((r) => (r.key === key ? { ...r, ...p } : r)));
  const toggleAddon = (key: string, id: string) =>
    setRows((l) => l.map((r) => (r.key === key ? { ...r, addons: r.addons.includes(id) ? r.addons.filter((x) => x !== id) : [...r.addons, id] } : r)));

  function removeRow(r: Row) {
    if (!r.id) return setRows((l) => l.filter((x) => x.key !== r.key));
    Alert.alert(
      `Tirar ${r.name || term.este}?`,
      (r.currentStock ?? 0) > 0 ? `Ainda tem ${r.currentStock} em stock, que deixa de contar. O histórico de vendas mantém-se.` : 'O histórico de vendas mantém-se.',
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Tirar', style: 'destructive', onPress: () => { setRemoved((l) => [...l, r.id!]); setRows((l) => l.filter((x) => x.key !== r.key)); } },
      ],
    );
  }

  // Igual à criação: compra por embalagem, custo por embalagem, "sabor" ou "cor".
  const pack: string = template?.howMade === 'revenda' && template?.purchaseLabel ? template.purchaseLabel : '';
  const defFactor: string = template?.purchaseFactor > 1 ? String(template.purchaseFactor) : '';
  const term = termText(getVariantTerm(catName));
  const costLabel = template?.howMade === 'revenda' ? (pack || (template?.unit === 'unidade' ? 'unidade' : template?.unit)) : undefined;
  const draftCost = (v: VariantDraft) => {
    if (template?.howMade === 'faco_sei') return recipeUnit;
    if (template?.howMade !== 'revenda') return 0;
    const pc = int(v.packCost);
    if (!(pc > 0)) return 0;
    return pc / (pack ? parseFloat(v.factor.replace(',', '.')) || parseFloat(defFactor) || 1 : 1);
  };
  const namedDrafts = drafts.filter((d) => d.name.trim().length > 0);
  const draftsOk = namedDrafts.every(
    (d) =>
      (int(d.price) > 0 || template?.kind === 'complemento') &&
      (!pack || ((parseFloat((d.factor || defFactor).replace(',', '.')) || 0) > 0 && (!template?.trackStock || d.loose !== ''))),
  );
  const valid =
    family.trim().length > 0 &&
    rows.length + namedDrafts.length > 0 &&
    rows.every((r) => r.name.trim().length > 0 && int(r.price) > 0) &&
    draftsOk;
  const hint = !family.trim()
    ? 'Escreve o nome da família.'
    : rows.some((r) => !r.name.trim())
      ? `Falta o nome de ${term.um}.`
      : rows.some((r) => int(r.price) <= 0)
        ? `Falta o preço de ${term.um}.`
        : !draftsOk
          ? pack
            ? `Nos ${term.novos}: preço, unidades por ${pack} e unidades soltas (pode ser 0).`
            : `Falta o preço em ${term.um} que estás a adicionar.`
          : '';

  async function save() {
    if (!valid || saving) return;
    setSaving(true);
    try {
      const group = family.trim();
      if (!template && namedDrafts.length > 0) {
        Alert.alert('Sem produto base', `Abre a família a partir de um produto já guardado para poderes adicionar ${term.many}.`);
        setSaving(false);
        return;
      }
      for (const r of rows) {
        // Com embalagem, o campo é o custo de 1 embalagem; guarda-se o custo por unidade.
        const typed = int(r.cost);
        const cost = typed > 0 ? typed / (pack ? r.factor || 1 : 1) : 0;
        await productRepo.update(r.id!, { name: r.name.trim(), salePrice: int(r.price), groupName: group, ...(cost > 0 ? { costPrice: cost } : {}) });
        await relationsRepo.setAddons(r.id!, r.addons);
      }
      // Sabores novos: mesmas regras da criação (embalagem, fechadas + soltas, custo por embalagem).
      const saborCount = namedDrafts.length;
      for (const d of namedDrafts) {
        const nid = randomUUID();
        const vf = parseFloat((d.factor || defFactor).replace(',', '.')) || 1;
        const qty = parseFloat(d.stock.replace(',', '.')) || 0;
        const lo = parseInt(d.loose || '0', 10) || 0;
        const units = template.trackStock ? Math.round(pack ? qty * vf + lo : qty) : 0;
        const pc = int(d.packCost);
        const cost = pc > 0 ? pc / (pack ? vf : 1) : 0;
        await productRepo.createWithId(nid, {
          name: d.name.trim(),
          unit: template.unit,
          salePrice: int(d.price),
          photoUri: template.photoUri,
          categoryId: template.categoryId,
          kind: template.kind,
          trackStock: template.trackStock,
          howMade: template.howMade,
          groupName: group,
          purchaseLabel: template.purchaseLabel,
          purchaseFactor: pack ? vf : template.purchaseFactor,
          ...(cost > 0 ? { costPrice: cost } : {}),
        });
        if (units > 0) await inventoryRepo.addMovement({ productId: nid, type: 'entrada', quantity: units, reason: 'stock inicial' });
        if (template.howMade !== 'revenda') {
          // Igual à criação: insumos e complementos escolhidos para ESTE sabor.
          const items = recipeToItems(compose.recipe, { perLeva: template.howMade === 'faco_nao_sei', saborKey: d.key, saborCount });
          if (items.length > 0) {
            await relationsRepo.setRecipe(nid, items);
            if (template.howMade === 'faco_sei') {
              const est = await inventoryRepo.estimateUnitCost(nid);
              if (est && est > 0) await productRepo.update(nid, { costPrice: est });
            }
          }
          const addonIds = compose.addonIds.filter((a) => {
            const sel = compose.addonScope[a];
            return !sel || saborCount < 2 || sel.includes(d.key);
          });
          if (addonIds.length > 0) await relationsRepo.setAddons(nid, addonIds);
        }
      }
      for (const id of removed) await productRepo.softDelete(id);
      leaveToCaller();
    } catch (e) {
      Alert.alert('Erro', 'Não foi possível guardar as alterações.');
      setSaving(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScreenHeader title={term.Many} onBack={() => leaveToCaller()} />

      <ScrollView contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 120 }} keyboardShouldPersistTaps="handled">
        <View style={styles.card}>
          <Text style={styles.label}>Nome do produto (família)</Text>
          <TextInput style={styles.input} value={family} onChangeText={setFamily} placeholder="Ex: Gasosa" placeholderTextColor={theme.colors.placeholder} />
          <Text style={styles.cap}>Cada {term.one} abaixo vende-se e conta o stock à parte.</Text>
        </View>

        {rows.map((r) => (
          <View key={r.key} style={styles.card}>
            <View style={styles.line}>
              <TextInput style={[styles.input, { flex: 1.4 }]} placeholder={productId && r.id ? `${term.One} deste produto` : `${term.One} (ex: ${term.example})`} placeholderTextColor={theme.colors.placeholder} value={r.name} onChangeText={(t) => patch(r.key, { name: t })} />
              {rows.length > 1 && (
                <Pressable hitSlop={8} onPress={() => removeRow(r)} style={styles.x}><X size={18} color={theme.colors.error} /></Pressable>
              )}
            </View>
            <View style={styles.line}>
              <View style={{ flex: 1 }}>
                <Text style={styles.cap}>Preço de venda</Text>
                <TextInput style={styles.input} keyboardType="number-pad" placeholder="0" placeholderTextColor={theme.colors.placeholder} value={r.price} onChangeText={(t) => patch(r.key, { price: fmt(t) })} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.cap}>Custo de 1 {pack || 'unidade'}</Text>
                <TextInput style={styles.input} keyboardType="number-pad" placeholder="opcional" placeholderTextColor={theme.colors.placeholder} value={r.cost} onChangeText={(t) => patch(r.key, { cost: digits(t) })} />
              </View>
            </View>
            {r.id && template?.trackStock && <Text style={styles.cap}>Stock actual: {r.currentStock}</Text>}
            {comps.length > 0 && (
              <View style={{ marginTop: 6 }}>
                <Text style={styles.cap}>Complementos {term.deste}</Text>
                <View style={styles.chips}>
                  {comps.map((c) => {
                    const on = r.addons.includes(c.id);
                    return (
                      <Pressable key={c.id} style={[styles.chip, on && styles.chipOn]} onPress={() => toggleAddon(r.key, c.id)}>
                        <Text style={[styles.chipText, on && styles.chipTextOn]}>{c.name}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            )}
          </View>
        ))}

        <VariantTermProvider categoryName={catName}>
        <Text style={styles.label}>Adicionar {term.many}</Text>
        <VariantsEditor
          value={drafts}
          onChange={setDrafts}
          showInitialStock={!!template?.trackStock}
          defaultPrice={rows[0]?.price ?? ''}
          packLabel={pack || undefined}
          defaultFactor={defFactor}
          costLabel={costLabel}
          costOf={draftCost}
        />

        {template && template.howMade !== 'revenda' && namedDrafts.length > 0 && (
          <ProductComposeCard
            value={compose}
            onChange={setCompose}
            recipeMode={template.howMade === 'faco_sei' ? 'sei' : 'leva'}
            unitLabel={template.unit === 'unidade' ? 'unidades' : template.unit}
            sabores={namedDrafts.map((d) => ({ key: d.key, name: d.name.trim() }))}
            onUnitCost={setRecipeUnit}
          />
        )}
        </VariantTermProvider>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) }]}>
        {!!hint && <Text style={[styles.cap, { textAlign: 'center', marginBottom: 6, color: theme.colors.error }]}>{hint}</Text>}
        <Pressable style={[styles.save, (!valid || saving) && { opacity: 0.4 }]} disabled={!valid || saving} onPress={save}>
          <Text style={styles.saveText}>{saving ? 'A guardar...' : `Guardar ${term.many}`}</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.colors.background },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 16 },
  back: { width: 40, height: 40, borderRadius: 20, backgroundColor: theme.colors.surfaceContainerLow, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 18, fontWeight: '800', color: theme.colors.onBackground },
  card: { backgroundColor: theme.colors.surfaceContainerLowest, borderRadius: 16, padding: 14, gap: 8, borderWidth: 1, borderColor: theme.colors.outlineVariant },
  line: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  label: { fontSize: 13, fontWeight: '700', color: theme.colors.onSurface },
  cap: { fontSize: 12, color: theme.colors.onSurfaceVariant, marginBottom: 2 },
  input: { backgroundColor: theme.colors.surfaceContainerLow, borderRadius: 12, paddingHorizontal: 12, height: 44, fontSize: 14, color: theme.colors.onSurface },
  x: { width: 36, height: 44, alignItems: 'center', justifyContent: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, backgroundColor: theme.colors.surfaceContainerLow },
  chipOn: { backgroundColor: theme.colors.primary },
  chipText: { fontWeight: '600', fontSize: 13, color: theme.colors.onSurface },
  chipTextOn: { color: theme.colors.onPrimary },
  add: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 14, borderRadius: 14, backgroundColor: theme.colors.surfaceContainerLow },
  addText: { color: theme.colors.primary, fontWeight: '800' },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: 16, backgroundColor: theme.colors.background },
  save: { height: 50, borderRadius: 14, backgroundColor: theme.colors.primary, alignItems: 'center', justifyContent: 'center' },
  saveText: { color: theme.colors.onPrimary, fontWeight: '800', fontSize: 15 },
});
