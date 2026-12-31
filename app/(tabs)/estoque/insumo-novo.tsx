import { DEFAULT_PRODUCT_OPTIONS, parseOptions, ProductOptions, PurchaseUnitCard, purchaseUnitValid } from '@/src/components/ProductOptionsCard';
import { ScreenHeader } from '@/src/components/ScreenHeader';
import { theme } from '@/src/constants/theme';
import { db } from '@/src/db/client';
import { InventoryRepository } from '@/src/repositories/inventory.repository';
import { ProductRepository } from '@/src/repositories/product.repository';
import { setCreatedSupply } from '@/src/utils/created-supply';
import { leaveToCaller } from '@/src/utils/navigation';
import { getUnitSuffix } from '@/src/constants/unit-labels';
import { isValidProductName } from '@/src/utils/validation';
import { randomUUID } from 'expo-crypto';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

const productRepo = new ProductRepository(db);
const inventoryRepo = new InventoryRepository(db);
const UNITS = ['kg', 'litro', 'unidade', 'pacote'] as const;
// Com vírgula, os pontos são milhares; sem vírgula, o ponto é decimal (0.5).
const num = (t: string) => parseFloat(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t) || 0;

/** Criação simples de insumo (matéria-prima) ou complemento (muamba, sal). */
export default function NovoInsumo() {
  const { kind } = useLocalSearchParams<{ kind?: string }>();
  const isComp = kind === 'complemento';
  const [name, setName] = useState('');
  const [unit, setUnit] = useState<(typeof UNITS)[number]>(isComp ? 'unidade' : 'kg');
  const [price, setPrice] = useState('');
  const [track, setTrack] = useState(!isComp);
  const [opts, setOpts] = useState<ProductOptions>({ ...DEFAULT_PRODUCT_OPTIONS, kind: isComp ? 'complemento' : 'insumo' });
  const [stock, setStock] = useState('');
  const [stockIn, setStockIn] = useState<'pack' | 'unit'>('unit');
  const [saving, setSaving] = useState(false);

  const factor = num(opts.purchaseFactor);
  const byPack = opts.purchaseLabel.trim().length > 0 && factor > 0;
  const initial = track ? Math.round(num(stock) * (byPack && stockIn === 'pack' ? factor : 1) * 100) / 100 : 0;
  const packName = opts.purchaseLabel.trim() || 'embalagem';
  const nameErr = name.trim().length > 0 && !isValidProductName(name);
  // Insumo: o custo de compra é obrigatório (sem ele não há custo de leva). Complemento mantém-no opcional.
  const costOk = isComp || !track || (parseInt(opts.purchaseCost || '0', 10) || 0) > 0;
  const canSave = name.trim().length > 0 && !nameErr && purchaseUnitValid(opts) && costOk && (!track || stock.trim() !== '');

  async function save() {
    if (!canSave || saving) return;
    setSaving(true);
    try {
      const id = randomUUID();
      await productRepo.createWithId(id, {
        name: name.trim(), unit, categoryId: null,
        salePrice: isComp ? Math.round(num(price)) : 0,
        ...parseOptions({ ...opts, groupName: '', trackStock: track }),
      });
      if (initial > 0) await inventoryRepo.addMovement({ productId: id, type: 'entrada', quantity: initial, reason: 'stock inicial' });
      setCreatedSupply({ id, name: name.trim(), kind: isComp ? 'complemento' : 'insumo' });
      leaveToCaller();
    } catch {
      Alert.alert('Erro', 'Não foi possível guardar.');
      setSaving(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
      <ScreenHeader title={isComp ? 'Novo complemento' : 'Novo insumo'} onBack={() => leaveToCaller()} />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }} keyboardShouldPersistTaps="handled">
        <Text style={styles.hint}>
          {isComp ? 'Vende-se junto de um produto principal (muamba, sal). Preço vazio = grátis. Dizes a que produtos pertence ao criar o produto.' : 'Matéria-prima que gastas para fazer produtos (farinha, óleo). Não se vende: só se vende o produto feito com ela.'}
        </Text>
        <View style={styles.card}>
          <Text style={styles.label}>Nome <Text style={styles.required}>*</Text></Text>
          <TextInput style={styles.input} value={name} onChangeText={setName} placeholder={isComp ? 'Ex: Muamba' : 'Ex: Farinha'} placeholderTextColor={theme.colors.placeholder} autoFocus />
          {nameErr && <Text style={styles.err}>O nome deve começar com letras.</Text>}
          <Text style={[styles.label, { marginTop: 12 }]}>Unidade</Text>
          <View style={styles.row}>
            {UNITS.map((u) => (
              <Pressable key={u} style={[styles.chip, unit === u && styles.chipOn]} onPress={() => setUnit(u)}>
                <Text style={[styles.chipText, unit === u && styles.chipTextOn]}>{unit === u ? '✓ ' : ''}{u}</Text>
              </Pressable>
            ))}
          </View>
          {isComp && (
            <>
              <Text style={[styles.label, { marginTop: 12 }]}>Preço (Kz, opcional)</Text>
              <TextInput style={styles.input} value={price} onChangeText={(t) => setPrice(t.replace(/[^0-9]/g, ''))} keyboardType="number-pad" placeholder="0 = grátis" placeholderTextColor={theme.colors.placeholder} />
            </>
          )}
        </View>

        <View style={[styles.card, styles.row, { alignItems: 'center', flexWrap: 'nowrap' }]}>
          <Text style={[styles.label, { flex: 1, marginBottom: 0 }]}>Controlar a quantidade em stock</Text>
          <Switch value={track} onValueChange={setTrack} />
        </View>

        {isComp && !track && (
          <View style={styles.card}>
            <Text style={styles.label}>Quanto te custa cada um? (Kz, opcional)</Text>
            <TextInput style={styles.input} value={opts.purchaseCost} onChangeText={(t) => setOpts({ ...opts, purchaseCost: t.replace(/[^0-9]/g, '') })} keyboardType="number-pad" placeholder="0" placeholderTextColor={theme.colors.placeholder} />
            <Text style={styles.hint}>Mesmo o que é grátis para o cliente tem custo para ti. Serve para calcular o lucro.</Text>
          </View>
        )}

        {track && <PurchaseUnitCard value={opts} onChange={setOpts} unitLabel={unit === 'unidade' ? 'unidades' : unit} uses={!isComp} />}

        {track && (
          <View style={styles.card}>
            <Text style={styles.label}>Quanto tens agora? <Text style={styles.required}>*</Text></Text>
            {byPack && (
              <View style={[styles.row, { marginBottom: 8 }]}>
                {(['unit', 'pack'] as const).map((k) => (
                  <Pressable key={k} style={[styles.chip, stockIn === k && styles.chipOn]} onPress={() => { setStockIn(k); setStock(''); }}>
                    <Text style={[styles.chipText, stockIn === k && styles.chipTextOn]}>{stockIn === k ? '✓ ' : ''}Em {k === 'unit' ? getUnitSuffix(unit, 2) : `${packName}s`}</Text>
                  </Pressable>
                ))}
              </View>
            )}
            <TextInput style={styles.input} value={stock} onChangeText={(t) => setStock(t.replace(/[^0-9.,]/g, ''))} keyboardType="decimal-pad" placeholder="0" placeholderTextColor={theme.colors.placeholder} />
            {byPack && stockIn === 'pack' && <Text style={styles.hint}>Pode ser meia {packName}: escreve 0,5. Cada {packName} tem {factor} {getUnitSuffix(unit, factor)}.</Text>}
            {byPack && initial > 0 && <Text style={styles.hint}>= {initial} {getUnitSuffix(unit, initial)} em stock</Text>}
          </View>
        )}
      </ScrollView>
      <View style={styles.footer}>
        <Pressable style={[styles.save, !canSave && { opacity: 0.4 }]} disabled={!canSave || saving} onPress={save}>
          <Text style={styles.saveText}>{saving ? 'A guardar...' : 'Guardar'}</Text>
        </Pressable>
      </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.colors.background },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 16 },
  back: { width: 40, height: 40, borderRadius: 20, backgroundColor: theme.colors.surfaceContainerLow, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 18, fontWeight: '800', color: theme.colors.onBackground },
  hint: { fontSize: 12, color: theme.colors.onSurfaceVariant },
  card: { backgroundColor: theme.colors.surfaceContainerLowest, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: theme.colors.outlineVariant },
  label: { fontSize: 13, fontWeight: '600', color: theme.colors.onSurface, marginBottom: 6 },
  input: { backgroundColor: theme.colors.surfaceContainerLow, borderRadius: 12, paddingHorizontal: 14, height: 44, fontSize: 14, color: theme.colors.onSurface },
  err: { color: theme.colors.error, fontSize: 12, marginTop: 4 },
  required: { color: theme.colors.error },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, backgroundColor: theme.colors.surfaceContainerLow, borderWidth: 2, borderColor: theme.colors.outlineVariant },
  chipOn: { backgroundColor: theme.colors.primaryContainer, borderColor: theme.colors.primary },
  chipText: { fontWeight: '600', color: theme.colors.onSurface },
  chipTextOn: { fontWeight: '800' },
  footer: { padding: 16 },
  save: { backgroundColor: theme.colors.primary, borderRadius: 14, height: 50, alignItems: 'center', justifyContent: 'center' },
  saveText: { color: theme.colors.onPrimary, fontWeight: '800', fontSize: 15 },
});
