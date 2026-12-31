import { useVariantTerm } from '@/src/components/VariantTermContext';
import { CenteredModal } from '@/src/components/CenteredModal';
import { theme } from '@/src/constants/theme';
import { Check, Plus } from 'lucide-react-native';
import { useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

export type PickItem = { id: string; name: string; sub?: string };
export type Sabor = { key: string; name: string };

/** Texto curto: "todos os sabores" ou "Laranja, Limão". */
export function scopeText(sel: string[] | undefined, sabores: Sabor[], all = 'todos os sabores') {
  if (!sel || sel.length === 0 || sel.length >= sabores.length) return all;
  return sabores.filter((s) => sel.includes(s.key)).map((s) => s.name || '—').join(', ');
}

/** Escolher vários insumos/complementos de uma lista (com atalho para criar um novo). */
export function SupplyPickerModal({
  visible,
  onClose,
  title,
  items,
  selected,
  onToggle,
  onCreate,
  createLabel,
  emptyText,
}: {
  visible: boolean;
  onClose: () => void;
  title: string;
  items: PickItem[];
  selected: string[];
  onToggle: (id: string) => void;
  onCreate: () => void;
  createLabel: string;
  emptyText: string;
}) {
  const [q, setQ] = useState('');
  const [layoutH, setLayoutH] = useState(0);
  const [contentH, setContentH] = useState(0);
  const [offsetY, setOffsetY] = useState(0);
  // Há mais itens fora da vista enquanto o fim da lista não foi alcançado.
  const hasMore = contentH > layoutH + 4 && offsetY + layoutH < contentH - 8;
  const list = items.filter((i) => i.name.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <CenteredModal visible={visible} onClose={onClose}>
      <Text style={styles.title}>{title}</Text>
      {items.length > 7 && (
        <TextInput style={styles.search} placeholder="Procurar..." placeholderTextColor={theme.colors.placeholder} value={q} onChangeText={setQ} />
      )}
      {items.length === 0 && <Text style={styles.cap}>{emptyText}</Text>}
      <FlatList
        data={list}
        keyExtractor={(i) => i.id}
        style={{ maxHeight: 280 }}
        keyboardShouldPersistTaps="handled"
        nestedScrollEnabled
        showsVerticalScrollIndicator
        persistentScrollbar
        indicatorStyle="black"
        onLayout={(e) => setLayoutH(e.nativeEvent.layout.height)}
        onContentSizeChange={(_, h) => setContentH(h)}
        onScroll={(e) => setOffsetY(e.nativeEvent.contentOffset.y)}
        scrollEventThrottle={50}
        renderItem={({ item }) => {
          const on = selected.includes(item.id);
          return (
            <Pressable style={styles.row} onPress={() => onToggle(item.id)}>
              <View style={[styles.box, on && styles.boxOn]}>{on && <Check size={14} color={theme.colors.onPrimary} />}</View>
              <View style={{ flex: 1 }}>
                <Text style={styles.name}>{item.name}</Text>
                {item.sub ? <Text style={styles.cap}>{item.sub}</Text> : null}
              </View>
            </Pressable>
          );
        }}
      />
      {hasMore && <Text style={styles.moreHint}>↓ Desliza para ver mais</Text>}
      <Pressable style={styles.create} onPress={() => { onClose(); onCreate(); }}>
        <Plus size={16} color={theme.colors.primary} />
        <Text style={styles.createText}>{createLabel}</Text>
      </Pressable>
      <Pressable style={styles.done} onPress={onClose}>
        <Text style={styles.doneText}>Feito{selected.length > 0 ? ` (${selected.length})` : ''}</Text>
      </Pressable>
    </CenteredModal>
  );
}

/** "Em que sabores?" — todos por omissão. */
export function ScopeModal({
  visible,
  onClose,
  title,
  sabores,
  value,
  onChange,
}: {
  visible: boolean;
  onClose: () => void;
  title: string;
  sabores: Sabor[];
  value: string[] | undefined;
  onChange: (v: string[] | undefined) => void;
}) {
  const term = useVariantTerm();
  const all = !value || value.length === 0 || value.length >= sabores.length;
  const sel = all ? sabores.map((s) => s.key) : value!;
  const toggle = (k: string) => {
    const next = sel.includes(k) ? sel.filter((x) => x !== k) : [...sel, k];
    onChange(next.length === 0 || next.length >= sabores.length ? undefined : next);
  };
  return (
    <CenteredModal visible={visible} onClose={onClose}>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.cap}>Em que {term.many} se usa?</Text>
      <Pressable style={styles.row} onPress={() => onChange(undefined)}>
        <View style={[styles.box, all && styles.boxOn]}>{all && <Check size={14} color={theme.colors.onPrimary} />}</View>
        <Text style={styles.name}>{term.Todos}</Text>
      </Pressable>
      {sabores.map((s) => {
        const on = !all && sel.includes(s.key);
        return (
          <Pressable key={s.key} style={styles.row} onPress={() => (all ? onChange([s.key]) : toggle(s.key))}>
            <View style={[styles.box, on && styles.boxOn]}>{on && <Check size={14} color={theme.colors.onPrimary} />}</View>
            <Text style={styles.name}>{s.name || '(sem nome)'}</Text>
          </Pressable>
        );
      })}
      <Pressable style={styles.done} onPress={onClose}>
        <Text style={styles.doneText}>Feito</Text>
      </Pressable>
    </CenteredModal>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 17, fontWeight: '800', color: theme.colors.onSurface, marginBottom: 6 },
  cap: { fontSize: 12, color: theme.colors.onSurfaceVariant },
  moreHint: { textAlign: 'center', fontSize: 12, fontWeight: '700', color: theme.colors.primary, paddingVertical: 6 },
  name: { fontSize: 14, fontWeight: '600', color: theme.colors.onSurface },
  search: { backgroundColor: theme.colors.surfaceContainerLow, borderRadius: 12, paddingHorizontal: 12, height: 42, marginVertical: 8, color: theme.colors.onSurface },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  box: { width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: theme.colors.outline, alignItems: 'center', justifyContent: 'center' },
  boxOn: { backgroundColor: theme.colors.primary, borderColor: theme.colors.primary },
  create: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 12 },
  createText: { color: theme.colors.primary, fontWeight: '700', fontSize: 14 },
  done: { marginTop: 6, height: 46, borderRadius: 14, backgroundColor: theme.colors.primary, alignItems: 'center', justifyContent: 'center' },
  doneText: { color: theme.colors.onPrimary, fontWeight: '800', fontSize: 15 },
});
