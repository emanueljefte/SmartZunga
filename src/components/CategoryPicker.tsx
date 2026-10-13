import { DismissKeyboardView } from '@/src/components/DismissKeyboardView';
import { theme } from '@/src/constants/theme';
import { createCustomCategory, getAllCategories } from '@/src/repositories/product-category.repository';
import { ArrowDown, ArrowUp, Check, Plus } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type Category = { id: string; name: string; isFixed: boolean };

type Props = {
  categoryId: string | null;
  onChange: (id: string | null) => void;
};

export function CategoryPicker({ categoryId, onChange }: Props) {
  const insets = useSafeAreaInsets();
  const [categories, setCategories] = useState<Category[]>([]);
  const [showPicker, setShowPicker] = useState(false);
  const [showNewForm, setShowNewForm] = useState(false);
  const [newName, setNewName] = useState('');

  useEffect(() => {
    getAllCategories().then(setCategories);
  }, []);

  // Garante que a categoria "Outro" fica sempre em último lugar
  const sortedCategories = [...categories].sort((a, b) => {
    const isOutroA = a.name.trim().toLowerCase() === 'outro';
    const isOutroB = b.name.trim().toLowerCase() === 'outro';

    if (isOutroA) return 1;
    if (isOutroB) return -1;
    return a.name.localeCompare(b.name, 'pt');
  });

  const selected = categories.find((c) => c.id === categoryId);

  async function handleCreate() {
    if (!newName.trim()) return;
    const id = await createCustomCategory(newName.trim());
    const updatedCategories = await getAllCategories();
    setCategories(updatedCategories);
    onChange(id);
    setNewName('');
    setShowNewForm(false);
    setShowPicker(false);
  }

  return (
    <View>
      <Pressable style={styles.selector} onPress={() => setShowPicker(true)}>
        <Text style={styles.selectorText}>{selected?.name ?? 'Sem categoria'}</Text>
        {showPicker ? (
          <ArrowUp size={15} color={theme.colors.onSurface} />
        ) : (
          <ArrowDown size={15} color={theme.colors.onSurface} />
        )}
      </Pressable>

      <Modal visible={showPicker} transparent animationType="slide">
        <DismissKeyboardView>
          <KeyboardAvoidingView
            style={{ flex: 1 }}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          >
            <Pressable style={styles.overlay} onPress={() => setShowPicker(false)}>
              <Pressable
                style={[styles.box, { paddingBottom: insets.bottom + 20 }]}
                onPress={(e) => e.stopPropagation()}
              >
                {!showNewForm ? (
                  <>
                    <Text style={styles.title}>Categoria</Text>
                    
                    {/* Opção Sem Categoria (Limpa a seleção) */}
                    <Pressable
                      style={styles.row}
                      onPress={() => {
                        onChange(null);
                        setShowPicker(false);
                      }}
                    >
                      <Text style={styles.rowText}>Sem categoria</Text>
                      {!categoryId && <Check size={18} color={theme.colors.primary} />}
                    </Pressable>

                    {/* Lista das categorias ordenadas ("Outro" por último) */}
                    <FlatList
                      keyboardShouldPersistTaps="handled"
                      data={sortedCategories}
                      keyExtractor={(item) => item.id}
                      style={{ maxHeight: 280 }}
                      renderItem={({ item }) => (
                        <Pressable
                          style={styles.row}
                          onPress={() => {
                            onChange(item.id);
                            setShowPicker(false);
                          }}
                        >
                          <Text style={styles.rowText}>{item.name}</Text>
                          {categoryId === item.id && (
                            <Check size={18} color={theme.colors.primary} />
                          )}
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
                    <TextInput
                      style={styles.input}
                      value={newName}
                      onChangeText={setNewName}
                      placeholder="Ex: Produtos de limpeza"
                      placeholderTextColor={theme.colors.outline}
                      autoFocus
                      onSubmitEditing={handleCreate}
                      returnKeyType="done"
                    />
                    <View style={styles.actions}>
                      <Pressable
                        style={styles.cancelBtn}
                        onPress={() => {
                          setShowNewForm(false);
                          setNewName('');
                        }}
                      >
                        <Text style={styles.cancelText}>Voltar</Text>
                      </Pressable>
                      <Pressable
                        style={[styles.confirmBtn, !newName.trim() && styles.confirmBtnDisabled]}
                        onPress={handleCreate}
                        disabled={!newName.trim()}
                      >
                        <Text style={styles.confirmText}>Criar</Text>
                      </Pressable>
                    </View>
                  </>
                )}
              </Pressable>
            </Pressable>
          </KeyboardAvoidingView>
        </DismissKeyboardView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  selector: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: theme.colors.surfaceContainerLow,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    marginBottom: 15,
  },
  selectorText: { color: theme.colors.onSurface, fontSize: 15 },
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  box: {
    backgroundColor: theme.colors.surfaceContainerLowest,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    maxHeight: '80%',
  },
  title: { color: theme.colors.onSurface, fontSize: 16, fontWeight: '700', marginBottom: 12 },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 14,
    borderTopWidth: 1,
    borderTopColor: theme.colors.outlineVariant,
  },
  rowText: { color: theme.colors.onSurface, fontSize: 15 },
  newBtn: {
    flexDirection: 'row',
    gap: 6,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    marginTop: 4,
  },
  newBtnText: { color: theme.colors.primary, fontSize: 14, fontWeight: '600' },
  input: {
    backgroundColor: theme.colors.surfaceContainer,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 16,
    color: theme.colors.onSurface,
  },
  actions: { flexDirection: 'row', gap: 10, marginTop: 16 },
  cancelBtn: {
    flex: 1,
    backgroundColor: theme.colors.surfaceContainer,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  cancelText: { color: theme.colors.onSurfaceVariant, fontSize: 14, fontWeight: '600' },
  confirmBtn: {
    flex: 1,
    backgroundColor: theme.colors.primary,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  confirmBtnDisabled: { opacity: 0.5 },
  confirmText: { color: theme.colors.onPrimary, fontSize: 14, fontWeight: '600' },
});