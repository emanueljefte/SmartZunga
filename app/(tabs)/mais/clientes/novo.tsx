import { ScreenHeader } from '@/src/components/ScreenHeader';
import { COLORS } from '@/src/constants/colors';
import { db } from '@/src/db/client';
import { CustomerRepository } from '@/src/repositories/customer.repository';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

const customerRepo = new CustomerRepository(db);

export default function NovoClienteFornecedor() {
  const [type, setType] = useState<'cliente' | 'fornecedor'>('cliente');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [saving, setSaving] = useState(false);

  const canSave = name.trim().length > 0;

  async function handleSave() {
    if (!canSave || saving) return;
    setSaving(true);

    try {
      await customerRepo.create({
        type,
        name: name.trim(),
        phone: phone.trim() || undefined,
      });
      router.back();
    } catch {
      Alert.alert('Erro', 'Não foi possível guardar.');
      setSaving(false);
    }
  }

  return (
    <View style={styles.container}>
      <ScreenHeader title='Registo Cliente/Fornecedor' />
      <View style={styles.typeRow}>
        <Pressable
          style={[styles.typeChip, type === 'cliente' && styles.typeChipActive]}
          onPress={() => setType('cliente')}
        >
          <Text style={[styles.typeChipText, type === 'cliente' && styles.typeChipTextActive]}>Cliente</Text>
        </Pressable>
        <Pressable
          style={[styles.typeChip, type === 'fornecedor' && styles.typeChipActiveFornecedor]}
          onPress={() => setType('fornecedor')}
        >
          <Text style={[styles.typeChipText, type === 'fornecedor' && styles.typeChipTextActive]}>Fornecedor</Text>
        </Pressable>
      </View>

      <Text style={styles.label}>Nome</Text>
      <TextInput
        style={styles.input}
        placeholder="Ex: João Manuel"
        placeholderTextColor="#8A8A8A"
        value={name}
        onChangeText={setName}
        autoFocus
      />

      <Text style={styles.label}>Telefone (opcional)</Text>
      <TextInput
        style={styles.input}
        placeholder="9XX XXX XXX"
        placeholderTextColor="#8A8A8A"
        keyboardType="phone-pad"
        value={phone}
        onChangeText={setPhone}
      />

      <Pressable style={[styles.saveBtn, !canSave && styles.saveBtnDisabled]} onPress={handleSave} disabled={!canSave || saving}>
        <Text style={styles.saveBtnText}>{saving ? 'A guardar...' : 'Guardar'}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background, padding: 20, gap: 6 },
  typeRow: { flexDirection: 'row', gap: 10, marginBottom: 8 },
  typeChip: { flex: 1, backgroundColor: COLORS.surface, borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  typeChipActive: { backgroundColor: COLORS.primary },
  typeChipActiveFornecedor: { backgroundColor: COLORS.danger },
  typeChipText: { color: '#8A8A8A', fontSize: 14, fontWeight: '600' },
  typeChipTextActive: { color: '#FFFFFF' },
  label: { color: '#8A8A8A', fontSize: 13, marginTop: 14, marginBottom: 6 },
  input: { backgroundColor: COLORS.surface, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 14, fontSize: 16, color: '#FFFFFF' },
  saveBtn: { backgroundColor: COLORS.primary, borderRadius: 12, paddingVertical: 16, alignItems: 'center', marginTop: 28 },
  saveBtnDisabled: { backgroundColor: COLORS.surface },
  saveBtnText: { color: '#FFFFFF', fontSize: 16, fontWeight: '600' },
});