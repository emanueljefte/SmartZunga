import { ScreenHeader } from '@/src/components/ScreenHeader';
import { theme } from '@/src/constants/theme';
import { db } from '@/src/db/client';
import { KixikilaRepository } from '@/src/repositories/kixikila.repository';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

const kixikilaRepo = new KixikilaRepository(db);

export default function EditarKixikila() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [name, setName] = useState('');
  const [frequency, setFrequency] = useState<'semanal' | 'mensal'>('mensal');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    kixikilaRepo.getGroupDetail(id).then((detail) => {
      setName(detail.group.name);
      setFrequency(detail.group.frequency);
    });
  }, [id]);

  async function handleSave() {
    if (!name.trim() || saving) return;
    setSaving(true);
    try {
      await kixikilaRepo.updateGroupMeta(id, { name: name.trim(), frequency });
      router.back();
    } catch {
      Alert.alert('Erro', 'Não foi possível guardar as alterações.');
      setSaving(false);
    }
  }

  return (
    <View style={styles.container}>
      <ScreenHeader title="Editar Kixikila" />
      <View style={styles.content}>
        <Text style={styles.label}>Nome do grupo</Text>
        <TextInput style={styles.input} value={name} onChangeText={setName} />

        <Text style={styles.label}>Frequência</Text>
        <View style={styles.freqRow}>
          <Pressable style={[styles.freqChip, frequency === 'semanal' && styles.freqChipActive]} onPress={() => setFrequency('semanal')}>
            <Text style={[styles.freqChipText, frequency === 'semanal' && styles.freqChipTextActive]}>Semanal</Text>
          </Pressable>
          <Pressable style={[styles.freqChip, frequency === 'mensal' && styles.freqChipActive]} onPress={() => setFrequency('mensal')}>
            <Text style={[styles.freqChipText, frequency === 'mensal' && styles.freqChipTextActive]}>Mensal</Text>
          </Pressable>
        </View>

        <Text style={styles.hint}>
          A ordem dos participantes e o valor da quota não podem ser alterados depois da primeira contribuição registada.
        </Text>

        <Pressable style={[styles.saveBtn, !name.trim() && styles.saveBtnDisabled]} onPress={handleSave} disabled={!name.trim() || saving}>
          <Text style={styles.saveBtnText}>{saving ? 'A guardar...' : 'Guardar'}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.background },
  content: { padding: 20, gap: 6 },
  label: { color: theme.colors.onSurfaceVariant, fontSize: 13, marginTop: 14, marginBottom: 6 },
  input: { backgroundColor: theme.colors.surfaceContainerLow, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 14, fontSize: 16, color: theme.colors.onSurface },
  freqRow: { flexDirection: 'row', gap: 10 },
  freqChip: { flex: 1, backgroundColor: theme.colors.surfaceContainerLow, borderRadius: 12, paddingVertical: 12, alignItems: 'center' },
  freqChipActive: { backgroundColor: theme.colors.primary },
  freqChipText: { color: theme.colors.onSurfaceVariant, fontSize: 14, fontWeight: '600' },
  freqChipTextActive: { color: theme.colors.onPrimary },
  hint: { color: theme.colors.onSurfaceVariant, fontSize: 12, marginTop: 12, fontStyle: 'italic' },
  saveBtn: { backgroundColor: theme.colors.primary, borderRadius: 12, paddingVertical: 16, alignItems: 'center', marginTop: 24 },
  saveBtnDisabled: { backgroundColor: theme.colors.surfaceContainerLow },
  saveBtnText: { color: theme.colors.onPrimary, fontSize: 16, fontWeight: '600' },
});