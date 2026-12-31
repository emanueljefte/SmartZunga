import { AppAlertModal } from '@/src/components/AppAlertModal';
import { CenteredModal } from '@/src/components/CenteredModal';
import { theme } from '@/src/constants/theme';
import { getUnitSuffix } from '@/src/constants/unit-labels';
import { db } from '@/src/db/client';
import { BatchRepository, BatchSummary, batchResultText } from '@/src/repositories/batch.repository';
import { InsufficientStockError } from '@/src/repositories/inventory.repository';
import { refreshScheduledNotifications } from '@/src/repositories/notifications.repository';
import { ProductRepository } from '@/src/repositories/product.repository';
import { consumeCreatedSupply } from '@/src/utils/created-supply';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

const batchRepo = new BatchRepository(db);
const productRepo = new ProductRepository(db);

type Insumo = { id: string; name: string; unit: string; stock: number };
type Row = { id: string; qty: string };
type Modal = 'start' | 'confirm' | 'result' | null;

const kz = (n: number) => `${Math.round(n).toLocaleString('pt-AO')} Kz`;
const num = (t: string) => parseFloat(t.replace(',', '.')) || 0;

/**
 * Levas de um produto que não se sabe contar (pipoca, bolinho):
 * "Fiz uma leva" → vende-se normalmente → "Acabou a leva" → mostra o lucro.
 * Tudo (estado, botões e janelas) vive neste cartão.
 */
export function BatchSection({
  productId,
  onChanged,
  hideCard = false,
  onDismiss,
  onStarted,
}: {
  productId: string;
  onChanged?: () => void;
  /** Só a janela "Fiz uma leva", aberta logo (usado na Fatura, sem sair do ecrã). */
  hideCard?: boolean;
  /** Chamado quando a janela fecha (só com hideCard). */
  onDismiss?: () => void;
  /** Chamado quando a leva foi mesmo aberta (já gravada). */
  onStarted?: () => void | Promise<void>;
}) {
  const [open, setOpen] = useState<BatchSummary | null>(null);
  const [history, setHistory] = useState<BatchSummary[]>([]);
  const [insumos, setInsumos] = useState<Insumo[]>([]);
  const [modal, setModal] = useState<Modal>(null);
  const [alertCfg, setAlertCfg] = useState<{ title: string; message: string; type: 'warning' | 'danger' } | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [extra, setExtra] = useState('');
  const [result, setResult] = useState<BatchSummary | null>(null);
  const [lastCount, setLastCount] = useState(0);
  const [busy, setBusy] = useState(false);
  const seenOpen = useRef(false);
  const navigating = useRef(false);

  useEffect(() => {
    if (!hideCard) return;
    if (modal !== null) seenOpen.current = true;
    else if (seenOpen.current && !navigating.current && !alertCfg) onDismiss?.();
  }, [modal, hideCard, alertCfg]);

  useEffect(() => {
    if (hideCard) {
      setRows([]);
      setExtra('');
      setModal('start');
    }
  }, [hideCard]);

  const load = useCallback(async () => {
    const [o, h, all, last] = await Promise.all([
      batchRepo.getOpen(productId),
      batchRepo.listClosed(3, productId),
      productRepo.findAllWithStockAndCategory(),
      batchRepo.getLastIngredients(productId),
    ]);
    setOpen(o);
    setHistory(h);
    setInsumos(all.filter((p) => p.kind === 'insumo').map((p) => ({ id: p.id, name: p.name, unit: p.unit, stock: p.stock })));
    setLastCount(last.length);
  }, [productId]);

  // Ao voltar de "Novo insumo": reabre a leva com o insumo novo já escolhido.
  useFocusEffect(
    useCallback(() => {
      load();
      const c = consumeCreatedSupply('insumo');
      navigating.current = false;
      if (c) {
        setRows((r) => (r.some((x) => x.id === c.id) ? r : [...r, { id: c.id, qty: '' }]));
        setModal('start');
      }
    }, [load])
  );

  const toggle = (id: string) =>
    setRows((r) => (r.some((x) => x.id === id) ? r.filter((x) => x.id !== id) : [...r, { id, qty: '' }]));

  async function repeatLast() {
    const last = await batchRepo.getLastIngredients(productId);
    setRows(last.map((l) => ({ id: l.ingredientId, qty: String(l.quantity) })));
  }

  function openStart() {
    setRows([]);
    setExtra('');
    setModal('start');
  }

  async function start() {
    if (busy) return;
    setBusy(true);
    try {
      await batchRepo.open(
        productId,
        rows.map((r) => ({ ingredientId: r.id, quantity: num(r.qty) })),
        num(extra),
      );
      setModal(null);
      await load();
      onChanged?.();
      await onStarted?.();
      refreshScheduledNotifications();
    } catch (e) {
      if (e instanceof InsufficientStockError) {
        setAlertCfg({ type: 'warning', title: 'Falta insumo', message: `${e.productName}: tens ${e.available} e precisas de ${e.requested}. Regista a compra primeiro em Insumos.` });
      } else {
        setAlertCfg({ type: 'danger', title: 'Erro', message: e instanceof Error ? e.message : 'Não foi possível começar a leva.' });
      }
    } finally {
      setBusy(false);
    }
  }

  async function finish() {
    if (!open || busy) return;
    setBusy(true);
    try {
      const summary = await batchRepo.close(open.id);
      setResult(summary);
      setModal('result');
      await load();
      onChanged?.();
      refreshScheduledNotifications();
    } catch (e) {
      setAlertCfg({ type: 'danger', title: 'Erro', message: e instanceof Error ? e.message : 'Não foi possível fechar a leva.' });
    } finally {
      setBusy(false);
    }
  }

  const canStart = rows.length > 0 && rows.every((r) => num(r.qty) > 0) || (rows.length === 0 && num(extra) > 0);

  return (
    <View style={hideCard ? undefined : styles.card}>
      {!hideCard && <Text style={styles.title}>Levas</Text>}

      {!hideCard && (
        <>
      {open ? (
        <>
          <Text style={styles.sub}>
            Leva aberta desde {new Date(open.startedAt).toLocaleDateString('pt-AO', { day: '2-digit', month: 'short' })}
          </Text>
          {open.salesTotal >= open.totalCost && open.totalCost > 0 && (
            <Text style={[styles.sub, { fontWeight: '700', color: theme.colors.primary }]}>Já vendeste mais do que gastaste. Se a leva acabou, fecha-a.</Text>
          )}
          <View style={styles.line}><Text style={styles.label}>Gastaste</Text><Text style={styles.value}>{kz(open.totalCost)}</Text></View>
          <View style={styles.line}><Text style={styles.label}>Vendeste até agora</Text><Text style={styles.value}>{kz(open.salesTotal)}</Text></View>
          <Pressable style={styles.primary} onPress={() => setModal('confirm')}>
            <Text style={styles.primaryText}>Acabou a leva</Text>
          </Pressable>
        </>
      ) : (
        <>
          <Text style={styles.sub}>Não há leva aberta. Quando fizeres uma, regista o que gastaste; ao acabar, vês o lucro.</Text>
          <Pressable style={styles.primary} onPress={openStart}>
            <Text style={styles.primaryText}>Fiz uma leva</Text>
          </Pressable>
        </>
      )}

      {history.length > 0 && (
        <View style={{ marginTop: 14 }}>
          <Text style={styles.label}>Últimas levas</Text>
          {history.map((h) => (
            <View key={h.id} style={styles.line}>
              <Text style={styles.sub}>
                {new Date(h.startedAt).toLocaleDateString('pt-AO', { day: '2-digit', month: 'short' })} · {h.days} {h.days === 1 ? 'dia' : 'dias'}
              </Text>
              <Text style={[styles.value, h.profit < 0 && { color: theme.colors.error }]}>{h.profit >= 0 ? '+' : '−'}{kz(Math.abs(h.profit))}</Text>
            </View>
          ))}
        </View>
      )}

        </>
      )}

      {/* Fiz uma leva */}
      <CenteredModal visible={modal === 'start'} onClose={() => setModal(null)}>
        <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <Text style={styles.modalTitle}>O que gastaste nesta leva?</Text>
          {insumos.length === 0 ? (
            <>
              <Text style={styles.sub}>Ainda não tens insumos. Cria-os primeiro (farinha, óleo, milho…).</Text>
              <Pressable
                style={styles.primary}
                onPress={() => {
                  navigating.current = true;
                  setModal(null);
                  router.push({ pathname: '/(tabs)/estoque/insumo-novo', params: { kind: 'insumo' } });
                }}
              >
                <Text style={styles.primaryText}>Criar insumo</Text>
              </Pressable>
            </>
          ) : (
            <>
              {lastCount > 0 && (
                <Pressable style={styles.chip} onPress={repeatLast}>
                  <Text style={styles.chipText}>Repetir a última leva</Text>
                </Pressable>
              )}
              <Text style={styles.sub}>Toca nos insumos que usaste (gás e carvão também podem ser insumos):</Text>
              <View style={styles.chips}>
                {insumos.map((i) => {
                  const on = rows.some((r) => r.id === i.id);
                  return (
                    <Pressable key={i.id} style={[styles.chip, on && styles.chipOn]} onPress={() => toggle(i.id)}>
                      <Text style={[styles.chipText, on && styles.chipTextOn]}>{on ? '✓ ' : ''}{i.name}</Text>
                    </Pressable>
                  );
                })}
              </View>
              <Pressable
                style={styles.linkBtn}
                onPress={() => {
                  navigating.current = true;
                  setModal(null);
                  router.push({ pathname: '/(tabs)/estoque/insumo-novo', params: { kind: 'insumo' } });
                }}
              >
                <Text style={styles.linkText}>+ Criar insumo novo (gás, carvão…)</Text>
              </Pressable>
              {rows.map((r) => {
                const ing = insumos.find((i) => i.id === r.id);
                if (!ing) return null;
                return (
                  <View key={r.id} style={{ marginTop: 10 }}>
                    <Text style={styles.label}>Quanto de {ing.name} usaste? <Text style={styles.sub}>(tens {ing.stock} {getUnitSuffix(ing.unit, ing.stock)})</Text></Text>
                    <TextInput
                      style={styles.input}
                      keyboardType="decimal-pad"
                      placeholder={`em ${getUnitSuffix(ing.unit, 2)}`}
                      placeholderTextColor={theme.colors.placeholder}
                      value={r.qty}
                      onChangeText={(t) => setRows((l) => l.map((x) => (x.id === r.id ? { ...x, qty: t.replace(/[^0-9.,]/g, '') } : x)))}
                    />
                  </View>
                );
              })}
            </>
          )}
          <Text style={[styles.label, { marginTop: 14 }]}>Outros gastos da leva — opcional</Text>
          <Text style={styles.sub}>Para o que compras na hora e não guardas (ex: carvão avulso). Se guardas em casa, cria como insumo.</Text>
          <TextInput style={styles.input} keyboardType="number-pad" placeholder="Kz" placeholderTextColor={theme.colors.placeholder} value={extra} onChangeText={(t) => setExtra(t.replace(/[^0-9]/g, ''))} />
          <View style={styles.actions}>
            <Pressable style={styles.secondary} onPress={() => setModal(null)}><Text style={styles.secondaryText}>Cancelar</Text></Pressable>
            <Pressable style={[styles.primary, { flex: 1, marginTop: 0 }, (!canStart || busy) && { opacity: 0.4 }]} disabled={!canStart || busy} onPress={start}>
              <Text style={styles.primaryText}>Começar leva</Text>
            </Pressable>
          </View>
        </ScrollView>
      </CenteredModal>

      {/* Acabou? */}
      <CenteredModal visible={modal === 'confirm'} onClose={() => setModal(null)}>
        <Text style={styles.modalTitle}>A leva já acabou?</Text>
        <Text style={styles.sub}>Vou fechar a leva e mostrar quanto lucraste.</Text>
        <View style={styles.actions}>
          <Pressable style={styles.secondary} onPress={() => setModal(null)}><Text style={styles.secondaryText}>Ainda não</Text></Pressable>
          <Pressable style={[styles.primary, { flex: 1, marginTop: 0 }, busy && { opacity: 0.5 }]} disabled={busy} onPress={finish}>
            <Text style={styles.primaryText}>Sim, acabou</Text>
          </Pressable>
        </View>
      </CenteredModal>

      {/* Resultado */}
      <CenteredModal visible={modal === 'result'} onClose={() => setModal(null)}>
        <Text style={styles.modalTitle}>Leva de {result?.productName} fechada</Text>
        <Text style={styles.resultText}>{result ? batchResultText(result) : ''}</Text>
        <View style={styles.actions}>
          <Pressable style={styles.secondary} onPress={() => setModal(null)}><Text style={styles.secondaryText}>Ok</Text></Pressable>
          <Pressable style={[styles.primary, { flex: 1, marginTop: 0 }]} onPress={openStart}>
            <Text style={styles.primaryText}>Fazer nova leva</Text>
          </Pressable>
        </View>
      </CenteredModal>
      <AppAlertModal
        visible={!!alertCfg}
        type={alertCfg?.type}
        title={alertCfg?.title ?? ''}
        message={alertCfg?.message ?? ''}
        onConfirm={() => setAlertCfg(null)}
        onCancel={() => setAlertCfg(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: theme.colors.surfaceContainerLowest, borderRadius: 16, padding: 16, marginBottom: 16, borderWidth: 1, borderColor: theme.colors.outlineVariant },
  title: { fontSize: 16, fontWeight: '800', color: theme.colors.onSurface },
  sub: { fontSize: 12, color: theme.colors.onSurfaceVariant, marginTop: 4 },
  label: { fontSize: 13, fontWeight: '600', color: theme.colors.onSurface, marginTop: 6 },
  line: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 6 },
  value: { fontSize: 14, fontWeight: '800', color: theme.colors.onSurface },
  primary: { backgroundColor: theme.colors.primary, borderRadius: 14, height: 48, alignItems: 'center', justifyContent: 'center', marginTop: 14 },
  primaryText: { color: theme.colors.onPrimary, fontWeight: '800', fontSize: 15 },
  secondary: { height: 48, paddingHorizontal: 18, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.surfaceContainerLow },
  secondaryText: { color: theme.colors.onSurface, fontWeight: '700' },
  actions: { flexDirection: 'row', gap: 10, marginTop: 16 },
  modalTitle: { fontSize: 17, fontWeight: '800', color: theme.colors.onSurface, marginBottom: 4 },
  resultText: { fontSize: 15, lineHeight: 24, color: theme.colors.onSurface, marginTop: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  chip: { alignSelf: 'flex-start', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, backgroundColor: theme.colors.surfaceContainerLow, marginTop: 6, borderWidth: 2, borderColor: theme.colors.outlineVariant },
  chipOn: { backgroundColor: theme.colors.primaryContainer, borderColor: theme.colors.primary },
  linkBtn: { paddingVertical: 10 },
  linkText: { color: theme.colors.primary, fontWeight: '700', fontSize: 14 },
  chipText: { fontWeight: '600', fontSize: 13, color: theme.colors.onSurface },
  chipTextOn: { fontWeight: '800' },
  input: { backgroundColor: theme.colors.surfaceContainerLow, borderRadius: 12, paddingHorizontal: 12, height: 44, fontSize: 14, color: theme.colors.onSurface, marginTop: 6 },
});
