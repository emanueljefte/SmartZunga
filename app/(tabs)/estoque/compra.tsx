import { AppAlertModal } from "@/src/components/AppAlertModal";
import { AvatarInitials } from "@/src/components/AvatarInitials";
import { CenteredModal } from "@/src/components/CenteredModal";
import {
  ExtraItem,
  extrasTotal,
  PurchaseExtras,
} from "@/src/components/PurchaseExtras";
import { ScreenHeader } from "@/src/components/ScreenHeader";
import { UndoToast } from "@/src/components/UndoToast";
import { theme } from "@/src/constants/theme";
import { db } from "@/src/db/client";
import { CustomerRepository } from "@/src/repositories/customer.repository";
import { InventoryRepository } from "@/src/repositories/inventory.repository";
import {
  fullProductName,
  ProductRepository,
} from "@/src/repositories/product.repository";
import { leaveToCaller } from "@/src/utils/navigation";
import { Check, Package, Plus, Search, X } from "lucide-react-native";
import { useEffect, useState } from "react";
import {
  FlatList,
  Image,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";

type Opt = {
  id: string;
  name: string;
  unit: string;
  kind: "venda" | "insumo" | "complemento";
  packLabel: string;
  factor: number;
  photoUri: string | null;
};
type Line = {
  id: string;
  name: string;
  unit: string;
  kind: Opt["kind"];
  qty: string;
  paid: string;
  /** Produto comprado em caixa/saco: nome da embalagem (vazio = compra à unidade). */
  packLabel: string;
  /** Unidades por embalagem (vazio = por definir). */
  factor: string;
  factorWasKnown: boolean;
  loose: string;
};

const KIND_LABEL = {
  venda: "Produto",
  insumo: "Insumo",
  complemento: "Complemento",
} as const;
const digits = (t: string) => t.replace(/[^0-9]/g, "");
const num = (t: string) => parseFloat(t.replace(",", ".")) || 0;
const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Compra conjunta: uma ida ao mercado com vários produtos, insumos e complementos.
 * Os gastos adicionais (transporte, carregador…) são repartidos pelos itens em
 * proporção ao que pagaste por cada um, e entram no custo de cada unidade.
 */
export default function CompraConjunta() {
  const insets = useSafeAreaInsets();
  const inventoryRepo = new InventoryRepository(db);
  const [options, setOptions] = useState<Opt[]>([]);
  const [lines, setLines] = useState<Line[]>([]);
  const [extras, setExtras] = useState<ExtraItem[]>([]);
  const [pLayoutH, setPLayoutH] = useState(0);
  const [pContentH, setPContentH] = useState(0);
  const [pOffset, setPOffset] = useState(0);
  const pickMore =
    pContentH > pLayoutH + 4 && pOffset + pLayoutH < pContentH - 8;
  const [picking, setPicking] = useState(false);
  const [q, setQ] = useState("");
  const [saving, setSaving] = useState(false);
  const [suppliers, setSuppliers] = useState<{ id: string; name: string }[]>(
    [],
  );
  const [supplierId, setSupplierId] = useState<string | null>(null);
  /** Linhas com "mais opções" abertas (unidades por embalagem e soltas). */
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  /** Último item removido, para "Desfazer". */
  const [undoLine, setUndoLine] = useState<{
    line: Line;
    index: number;
  } | null>(null);
  const [alertCfg, setAlertCfg] = useState<{
    title: string;
    message: string;
    type: "warning" | "danger";
  } | null>(null);

  useEffect(() => {
    new CustomerRepository(db)
      .findAll()
      .then((c) =>
        setSuppliers(
          c
            .filter((x) => x.type === "fornecedor")
            .map((x) => ({ id: x.id, name: x.name })),
        ),
      )
      .catch(() => {});
    new ProductRepository(db)
      .findAllWithStockAndCategory()
      .then((ps) =>
        setOptions(
          ps
            // Produtos "eu faço" saem dos insumos (leva/produção), não se compram.
            .filter(
              (p) =>
                p.trackStock &&
                !(p.kind === "venda" && p.howMade && p.howMade !== "revenda"),
            )
            .map((p) => ({
              id: p.id,
              name: fullProductName(p),
              unit: p.unit,
              kind: p.kind,
              packLabel: (p.purchaseLabel ?? "").trim(),
              factor: p.purchaseFactor > 1 ? p.purchaseFactor : 0,
              photoUri: p.photoUri ?? null,
            }))
            .sort((a, b) =>
              a.name.localeCompare(b.name, "pt", { sensitivity: "base" }),
            ),
        ),
      )
      .catch(() => {});
  }, []);

  const patch = (id: string, p: Partial<Line>) =>
    setLines((l) => l.map((x) => (x.id === id ? { ...x, ...p } : x)));
  const extrasSum = extrasTotal(extras);
  /** Unidades que entram em stock: embalagens × unidades por embalagem + soltas (ou a quantidade direta). */
  const unitsOf = (l: Line) =>
    l.packLabel
      ? Math.round(num(l.qty) * num(l.factor) + num(l.loose))
      : num(l.qty);
  const goodsTotal = lines.reduce((s, l) => s + num(l.paid), 0);
  const validLines = lines.filter(
    (l) =>
      unitsOf(l) > 0 && num(l.paid) > 0 && (!l.packLabel || num(l.factor) > 0),
  );
  const canSave =
    validLines.length > 0 && validLines.length === lines.length && !saving;

  /** Parte dos gastos de cada item, proporcional ao que pagou (o último leva o resto). */
  const shareOf = (l: Line, idx: number) => {
    if (extrasSum <= 0 || goodsTotal <= 0) return 0;
    if (idx === lines.length - 1) {
      const before = lines
        .slice(0, idx)
        .reduce(
          (s, x) => s + Math.round((num(x.paid) / goodsTotal) * extrasSum),
          0,
        );
      return Math.max(0, extrasSum - before);
    }
    return Math.round((num(l.paid) / goodsTotal) * extrasSum);
  };

  async function save() {
    if (!canSave) return;
    setSaving(true);
    try {
      const transportTotal = extras
        .filter((e) => e.type === "Transporte")
        .reduce((s, e) => s + (parseInt(e.amount || "0", 10) || 0), 0);
      await db.transaction(async (tx) => {
        for (let i = 0; i < lines.length; i++) {
          const l = lines[i];
          const share = shareOf(l, i);
          // Mantém a proporção transporte / outros dentro da parte deste item.
          const tShare =
            extrasSum > 0
              ? Math.round((share * transportTotal) / extrasSum)
              : 0;
          await inventoryRepo.addMovement(
            {
              productId: l.id,
              type: "entrada",
              quantity: unitsOf(l),
              reasonCategory: "compra",
              reason: "Compra conjunta",
              supplierId: supplierId ?? undefined,
              unitCost: num(l.paid) / unitsOf(l),
              extras: { transport: tShare, other: Math.max(0, share - tShare) },
            },
            tx as any,
          );
          // Embalagem "por definir": guarda as unidades por embalagem para as próximas compras.
          if (l.packLabel && !l.factorWasKnown && num(l.factor) > 0) {
            await new ProductRepository(db).update(l.id, {
              purchaseFactor: num(l.factor),
            });
          }
        }
      });
      leaveToCaller();
    } catch (e) {
      setAlertCfg({
        type: "danger",
        title: "Erro",
        message:
          e instanceof Error
            ? e.message
            : "Não foi possível registar a compra.",
      });
      setSaving(false);
    }
  }

  const list = options.filter((o) =>
    o.name.toLowerCase().includes(q.trim().toLowerCase()),
  );

  function addOption(item: Opt) {
    if (lines.some((l) => l.id === item.id)) return;
    setLines((l) => [
      ...l,
      {
        id: item.id,
        name: item.name,
        unit: item.unit,
        kind: item.kind,
        qty: "",
        paid: "",
        packLabel: item.packLabel,
        factor: item.factor > 0 ? String(item.factor) : "",
        factorWasKnown: item.factor > 0,
        loose: "",
      },
    ]);
  }

  function removeLine(id: string) {
    const index = lines.findIndex((x) => x.id === id);
    if (index < 0) return;
    setUndoLine({ line: lines[index], index });
    setLines((x) => x.filter((i) => i.id !== id));
  }

  function undoRemove() {
    if (!undoLine) return;
    const { line, index } = undoLine;
    setLines((x) =>
      x.some((l) => l.id === line.id)
        ? x
        : [...x.slice(0, index), line, ...x.slice(index)],
    );
    setUndoLine(null);
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right"]}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <ScreenHeader title="Compra conjunta" onBack={() => leaveToCaller()} />
        <ScrollView
          contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 140 }}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={styles.hint}>
            Foste ao mercado? Junta tudo aqui. Os gastos (transporte…) põem-se
            uma só vez e a app reparte-os pelos itens.
          </Text>

          {suppliers.length > 0 && (
            <View style={{ gap: 8 }}>
              <Text style={styles.hint}>
                Fornecedor (opcional): a compra fica na fatura dele.
              </Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 14, paddingVertical: 2 }}
              >
                {suppliers.map((sp) => {
                  const on = supplierId === sp.id;
                  return (
                    <Pressable
                      key={sp.id}
                      onPress={() => setSupplierId(on ? null : sp.id)}
                      style={{ alignItems: "center", width: 64, gap: 4 }}
                    >
                      <View style={[styles.supRing, on && styles.supRingOn]}>
                        <AvatarInitials name={sp.name} size={48} />
                        {on && (
                          <View style={styles.supCheck}>
                            <Check size={12} color={theme.colors.onPrimary} />
                          </View>
                        )}
                      </View>
                      <Text
                        style={{
                          fontSize: 11,
                          color: theme.colors.onSurface,
                          fontWeight: on ? "800" : "500",
                        }}
                        numberOfLines={1}
                      >
                        {sp.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>
          )}

          {lines.map((l, idx) => {
            const share = shareOf(l, idx);
            const units = unitsOf(l);
            const unitCost = units > 0 ? (num(l.paid) + share) / units : 0;
            return (
              <View key={l.id} style={styles.card}>
                <View style={styles.cardTop}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.name} numberOfLines={1}>
                      {l.name}
                    </Text>
                    <Text style={styles.kind}>
                      {KIND_LABEL[l.kind]} · {l.unit}
                    </Text>
                  </View>
                  <Pressable hitSlop={10} onPress={() => removeLine(l.id)}>
                    <X size={18} color={theme.colors.error} />
                  </Pressable>
                </View>
                {l.packLabel ? (
                  <>
                    <View style={styles.row}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.label}>Nº de {l.packLabel}</Text>
                        <TextInput
                          style={styles.input}
                          keyboardType="decimal-pad"
                          placeholder="Ex.: 2"
                          placeholderTextColor={theme.colors.placeholder}
                          value={l.qty}
                          onChangeText={(t) =>
                            patch(l.id, { qty: t.replace(/[^0-9.,]/g, "") })
                          }
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.label}>Pagaste (Kz)</Text>
                        <TextInput
                          style={styles.input}
                          keyboardType="number-pad"
                          placeholder="Ex.: 6000"
                          placeholderTextColor={theme.colors.placeholder}
                          value={l.paid}
                          onChangeText={(t) => patch(l.id, { paid: digits(t) })}
                        />
                      </View>
                    </View>
                    {(!l.factorWasKnown || expanded.has(l.id)) && (
                      <View style={styles.row}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.label}>
                            Un. por {l.packLabel}
                            {!l.factorWasKnown ? (
                              <Text style={{ color: theme.colors.error }}>
                                {" "}
                                *
                              </Text>
                            ) : null}
                          </Text>
                          <TextInput
                            style={[
                              styles.input,
                              !l.factorWasKnown &&
                                num(l.factor) <= 0 && {
                                  borderWidth: 1,
                                  borderColor: theme.colors.error,
                                },
                            ]}
                            keyboardType="decimal-pad"
                            placeholder="por definir"
                            placeholderTextColor={theme.colors.placeholder}
                            value={l.factor}
                            onChangeText={(t) =>
                              patch(l.id, {
                                factor: t.replace(/[^0-9.,]/g, ""),
                              })
                            }
                          />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.label}>
                            + unidades soltas (opcional)
                          </Text>
                          <TextInput
                            style={styles.input}
                            keyboardType="number-pad"
                            placeholder="Ex.: 0"
                            placeholderTextColor={theme.colors.placeholder}
                            value={l.loose}
                            onChangeText={(t) =>
                              patch(l.id, { loose: digits(t) })
                            }
                          />
                        </View>
                      </View>
                    )}
                    {l.factorWasKnown && (
                      <Pressable
                        onPress={() =>
                          setExpanded((prev) => {
                            const n = new Set(prev);
                            if (n.has(l.id)) n.delete(l.id);
                            else n.add(l.id);
                            return n;
                          })
                        }
                        hitSlop={8}
                      >
                        <Text style={styles.moreLink}>
                          {expanded.has(l.id)
                            ? "Menos opções"
                            : `Mais opções (unidades por ${l.packLabel}, soltas)`}
                        </Text>
                      </Pressable>
                    )}
                    {units > 0 && (
                      <Text style={styles.cap}>
                        = {units} unidades para vender
                      </Text>
                    )}
                  </>
                ) : (
                  <View style={styles.row}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.label}>Quantidade</Text>
                      <TextInput
                        style={styles.input}
                        keyboardType="decimal-pad"
                        placeholder="Ex.: 10"
                        placeholderTextColor={theme.colors.placeholder}
                        value={l.qty}
                        onChangeText={(t) =>
                          patch(l.id, { qty: t.replace(/[^0-9.,]/g, "") })
                        }
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.label}>Pagaste (Kz)</Text>
                      <TextInput
                        style={styles.input}
                        keyboardType="number-pad"
                        placeholder="Ex.: 3000"
                        placeholderTextColor={theme.colors.placeholder}
                        value={l.paid}
                        onChangeText={(t) => patch(l.id, { paid: digits(t) })}
                      />
                    </View>
                  </View>
                )}
                {unitCost > 0 && (
                  <Text style={styles.result}>
                    Custo real por {l.unit}:{" "}
                    {round2(unitCost).toLocaleString("pt-AO")} Kz
                    {share > 0
                      ? `  (inclui ${share.toLocaleString("pt-AO")} Kz de gastos)`
                      : ""}
                  </Text>
                )}
              </View>
            );
          })}

          <Pressable
            style={styles.addBtn}
            onPress={() => {
              setQ("");
              setPicking(true);
            }}
          >
            <Plus size={18} color={theme.colors.primary} />
            <Text style={styles.addText}>Adicionar item</Text>
          </Pressable>

          {lines.length > 0 && (
            <View style={styles.card}>
              <PurchaseExtras value={extras} onChange={setExtras} />
            </View>
          )}
        </ScrollView>

        {undoLine && (
          <UndoToast
            key={undoLine.line.id}
            visible
            message={`${undoLine.line.name} removido`}
            onUndo={undoRemove}
            onExpire={() => setUndoLine(null)}
            style={{ bottom: Math.max(insets.bottom, 16) + 108 }}
          />
        )}

        <View style={[styles.footer]}>
          {lines.length > 0 && (
            <View style={styles.cartInfo}>
              <Text style={styles.cartCount}>
                {lines.length} {lines.length === 1 ? "item" : "itens"}
              </Text>
              <Text style={styles.total}>
                {(goodsTotal + extrasSum).toLocaleString("pt-AO")} Kz
              </Text>
            </View>
          )}
          <Pressable
            style={[styles.save, !canSave && { opacity: 0.4 }]}
            disabled={!canSave}
            onPress={save}
          >
            <Text style={styles.saveText}>
              {saving ? "A guardar..." : "Registar compra"}
            </Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>

      <CenteredModal visible={picking} onClose={() => setPicking(false)}>
        <Text style={styles.modalTitle}>Adicionar item</Text>
        <View style={styles.search}>
          <Search size={16} color={theme.colors.outline} />
          <TextInput
            style={{ flex: 1, fontSize: 14, color: theme.colors.onSurface }}
            placeholder="Procurar..."
            placeholderTextColor={theme.colors.placeholder}
            value={q}
            onChangeText={setQ}
          />
        </View>
        <FlatList
          style={{ maxHeight: 360 }}
          data={list}
          numColumns={3}
          keyExtractor={(o) => o.id}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator
          persistentScrollbar
          indicatorStyle="black"
          onLayout={(e) => setPLayoutH(e.nativeEvent.layout.height)}
          onContentSizeChange={(_, h) => setPContentH(h)}
          onScroll={(e) => setPOffset(e.nativeEvent.contentOffset.y)}
          scrollEventThrottle={32}
          ListEmptyComponent={
            <Text style={styles.hint}>
              Nada encontrado (só aparecem itens com stock controlado).
            </Text>
          }
          renderItem={({ item }) => {
            const picked = lines.some((l) => l.id === item.id);
            return (
              <View style={styles.tileWrap}>
                <Pressable
                  style={[styles.tile, picked && styles.tileOn]}
                  onPress={() => addOption(item)}
                >
                  {item.photoUri ? (
                    <Image
                      source={{ uri: item.photoUri }}
                      style={styles.tileImg}
                      resizeMethod="resize"
                    />
                  ) : (
                    <View style={[styles.tileImg, styles.tileEmpty]}>
                      <Package size={24} color={theme.colors.outline} />
                    </View>
                  )}
                  {picked && (
                    <View style={styles.tileBadge}>
                      <Check size={14} color={theme.colors.onPrimary} />
                    </View>
                  )}
                  <Text style={styles.tileName} numberOfLines={2}>
                    {item.name}
                  </Text>
                  <Text style={styles.tileKind}>{KIND_LABEL[item.kind]}</Text>
                </Pressable>
              </View>
            );
          }}
        />
        {pickMore && (
          <Text
            style={[
              styles.hint,
              { textAlign: "center", marginTop: 6, fontWeight: "700" },
            ]}
          >
            ↓ Desliza para ver mais itens
          </Text>
        )}
        <Pressable style={styles.doneBtn} onPress={() => setPicking(false)}>
          <Text style={styles.doneText}>
            {lines.length > 0 ? `Pronto (${lines.length})` : "Fechar"}
          </Text>
        </Pressable>
      </CenteredModal>

      <AppAlertModal
        visible={!!alertCfg}
        type={alertCfg?.type}
        title={alertCfg?.title ?? ""}
        message={alertCfg?.message ?? ""}
        onConfirm={() => setAlertCfg(null)}
        onCancel={() => setAlertCfg(null)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.colors.background },
  hint: { fontSize: 13, color: theme.colors.onSurfaceVariant, lineHeight: 18 },
  card: {
    backgroundColor: theme.colors.surfaceContainerLowest,
    borderRadius: 16,
    padding: 14,
    gap: 10,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
  },
  cardTop: { flexDirection: "row", alignItems: "center", gap: 8 },
  name: {
    fontSize: 15,
    fontWeight: "700",
    color: theme.colors.onSurface,
    flexShrink: 1,
  },
  kind: { fontSize: 12, color: theme.colors.onSurfaceVariant },
  row: { flexDirection: "row", gap: 10 },
  label: {
    fontSize: 12,
    fontWeight: "600",
    color: theme.colors.onSurfaceVariant,
    marginBottom: 4,
  },
  input: {
    height: 44,
    borderRadius: 12,
    backgroundColor: theme.colors.surfaceContainerLow,
    paddingHorizontal: 12,
    fontSize: 15,
    color: theme.colors.onSurface,
  },
  cap: { fontSize: 12, color: theme.colors.onSurfaceVariant },
  result: { fontSize: 12, color: theme.colors.primary, fontWeight: "600" },
  addBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 14,
    borderRadius: 14,
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: theme.colors.primary,
  },
  addText: { color: theme.colors.primary, fontWeight: "700", fontSize: 14 },
  totalRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 6,
  },
  total: { fontSize: 18, fontWeight: "800", color: theme.colors.onSurface },
  footer: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: theme.colors.surfaceContainerLowest,
    borderTopWidth: 1,
    borderTopColor: theme.colors.outlineVariant,
  },
  save: {
    height: 52,
    borderRadius: 14,
    backgroundColor: theme.colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  saveText: { color: theme.colors.onPrimary, fontWeight: "800", fontSize: 16 },
  moreLink: { fontSize: 12, fontWeight: "700", color: theme.colors.primary },
  supRing: {
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 2,
    borderColor: "transparent",
    alignItems: "center",
    justifyContent: "center",
  },
  supRingOn: { borderColor: theme.colors.primary },
  supCheck: {
    position: "absolute",
    right: -2,
    bottom: -2,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: theme.colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  cartInfo: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
  },
  cartCount: {
    fontSize: 14,
    fontWeight: "700",
    color: theme.colors.onSurfaceVariant,
  },
  tileWrap: { width: "33.3333%", padding: 4 },
  tile: {
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: theme.colors.outlineVariant,
    overflow: "hidden",
    paddingBottom: 6,
    backgroundColor: theme.colors.surfaceContainerLowest,
  },
  tileOn: { borderColor: theme.colors.primary, opacity: 0.7 },
  tileImg: { width: "100%", aspectRatio: 1 },
  tileEmpty: {
    backgroundColor: theme.colors.surfaceContainerLow,
    alignItems: "center",
    justifyContent: "center",
  },
  tileBadge: {
    position: "absolute",
    top: 6,
    right: 6,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: theme.colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  tileName: {
    fontSize: 11,
    fontWeight: "700",
    color: theme.colors.onSurface,
    paddingHorizontal: 6,
    marginTop: 4,
    minHeight: 28,
  },
  tileKind: {
    fontSize: 10,
    color: theme.colors.onSurfaceVariant,
    paddingHorizontal: 6,
  },
  doneBtn: {
    marginTop: 10,
    height: 46,
    borderRadius: 12,
    backgroundColor: theme.colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  doneText: { color: theme.colors.onPrimary, fontWeight: "800", fontSize: 15 },
  modalTitle: {
    fontSize: 17,
    fontWeight: "800",
    color: theme.colors.onSurface,
    marginBottom: 10,
  },
  search: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    height: 42,
    borderRadius: 12,
    paddingHorizontal: 12,
    backgroundColor: theme.colors.surfaceContainerLow,
    marginBottom: 8,
  },
  pickRow: {
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.outlineVariant,
    gap: 2,
  },
});
