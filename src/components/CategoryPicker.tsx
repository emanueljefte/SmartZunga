import { theme } from '@/src/constants/theme';
import { createCustomCategory, getAllCategories } from '@/src/repositories/product-category.repository';
import { Check, Plus } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

type Category = { id: string; name: string; isFixed: boolean };

type Props = {
  categoryId: string | null;
  onChange: (id: string | null) => void;
};

export function CategoryPicker({ categoryId, onChange }: Props) {
  const [categories, setCategories] = useState<Category[]>([]);
  const [showPicker, setShowPicker] = useState(false);
  const [showNewForm, setShowNewForm] = useState(false);
  const [newName, setNewName] = useState('');

  useEffect(() => {
    getAllCategories().then(setCategories);
  }, []);

  const selected = categories.find((c) => c.id === categoryId);

  async function handleCreate() {
    if (!newName.trim()) return;
    const id = await createCustomCategory(newName);
    onChange(id);
    setNewName('');
    setShowNewForm(false);
    setShowPicker(false);
  }

  return (
    <View>
      <Pressable style={styles.selector} onPress={() => setShowPicker(true)}>
        <Text style={styles.selectorText}>{selected?.name ?? 'Sem categoria'}</Text>
      </Pressable>

      <Modal visible={showPicker} transparent animationType="slide">
        <Pressable style={styles.overlay} onPress={() => setShowPicker(false)}>
          <Pressable style={styles.box} onPress={() => { }}>
            {!showNewForm ? (
              <>
                <Text style={styles.title}>Categoria</Text>
                <Pressable style={styles.row} onPress={() => { onChange(null); setShowPicker(false); }}>
                  <Text style={styles.rowText}>Sem categoria</Text>
                  {!categoryId && <Check size={18} color={theme.colors.primary} />}
                </Pressable>
                <FlatList
                  keyboardShouldPersistTaps="handled"
                  data={categories}
                  keyExtractor={(item) => item.id}
                  style={{ maxHeight: 300 }}
                  renderItem={({ item }) => (
                    <Pressable style={styles.row} onPress={() => { onChange(item.id); setShowPicker(false); }}>
                      <Text style={styles.rowText}>{item.name}</Text>
                      {categoryId === item.id && <Check size={18} color={theme.colors.primary} />}
                    </Pressable>
                  )}
                />
                <Pressable style={styles.newBtn} onPress={() => setShowNewForm(true)}>
                  <Plus size={16} color={theme.colors.primary} />
                  <Text style={styles.newBtnText}>Criar categoria</Text>
                </Pressable>
              </>
            ) : (
              <>
                <Text style={styles.title}>Nova categoria</Text>
                <TextInput style={styles.input} value={newName} onChangeText={setNewName} placeholder="Ex: Produtos de limpeza" placeholderTextColor={theme.colors.outline} autoFocus />
                <View style={styles.actions}>
                  <Pressable style={styles.cancelBtn} onPress={() => setShowNewForm(false)}>
                    <Text style={styles.cancelText}>Voltar</Text>
                  </Pressable>
                  <Pressable style={styles.confirmBtn} onPress={handleCreate} disabled={!newName.trim()}>
                    <Text style={styles.confirmText}>Criar</Text>
                  </Pressable>
                </View>
              </>
            )}
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  selector: { backgroundColor: theme.colors.surfaceContainerLow, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 14 },
  selectorText: { color: theme.colors.onSurface, fontSize: 15 },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  box: { backgroundColor: theme.colors.surfaceContainerLowest, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, maxHeight: '75%' },
  title: { color: theme.colors.onSurface, fontSize: 16, fontWeight: '700', marginBottom: 8 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 14, borderTopWidth: 1, borderTopColor: theme.colors.outlineVariant },
  rowText: { color: theme.colors.onSurface, fontSize: 15 },
  newBtn: { flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', paddingVertical: 14, marginTop: 4 },
  newBtnText: { color: theme.colors.primary, fontSize: 14, fontWeight: '600' },
  input: { backgroundColor: theme.colors.surfaceContainer, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 14, fontSize: 16, color: theme.colors.onSurface },
  actions: { flexDirection: 'row', gap: 10, marginTop: 16 },
  cancelBtn: { flex: 1, backgroundColor: theme.colors.surfaceContainer, borderRadius: 12, paddingVertical: 12, alignItems: 'center' },
  cancelText: { color: theme.colors.onSurfaceVariant, fontSize: 14, fontWeight: '600' },
  confirmBtn: { flex: 1, backgroundColor: theme.colors.primary, borderRadius: 12, paddingVertical: 12, alignItems: 'center' },
  confirmText: { color: theme.colors.onPrimary, fontSize: 14, fontWeight: '600' },
});