import { ScreenHeader } from '@/src/components/ScreenHeader';
import { COLORS } from '@/src/constants/colors';
import { db } from '@/src/db/client';
import { KixikilaRepository } from '@/src/repositories/kixikila.repository';
import { router } from 'expo-router';
import { Plus, X } from 'lucide-react-native';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

const kixikilaRepo = new KixikilaRepository(db);

type MemberDraft = { name: string; isMe: boolean };

export default function NovaKixikila() {
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [frequency, setFrequency] = useState<'semanal' | 'mensal'>('mensal');
  const [members, setMembers] = useState<MemberDraft[]>([{ name: '', isMe: true }]);
  const [saving, setSaving] = useState(false);

  const canSave = name.trim() && Number(amount) > 0 && members.filter((m) => m.name.trim()).length >= 2;

  function addMember() {
    setMembers((prev) => [...prev, { name: '', isMe: false }]);
  }

  function updateMemberName(index: number, value: string) {
    setMembers((prev) => prev.map((m, i) => (i === index ? { ...m, name: value } : m)));
  }

  function removeMember(index: number) {
    setMembers((prev) => prev.filter((_, i) => i !== index));
  }

  async function handleSave() {
    if (!canSave || saving) return;
    setSaving(true);

    try {
      const groupId = await kixikilaRepo.createGroup({
        name: name.trim(),
        contributionAmount: Number(amount),
        frequency,
        members: members.filter((m) => m.name.trim()).map((m) => ({ name: m.name.trim(), isMe: m.isMe })),
      });
      router.replace(`/(tabs)/mais/kixikila/${groupId}`);
    } catch {
      Alert.alert('Erro', 'Não foi possível criar a kixikila.');
      setSaving(false);
    }
  }

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScreenHeader title="Nova Kixikila" />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.label}>Nome do grupo</Text>
        <TextInput
          style={styles.input}
          placeholder="Ex: Kixikila das vizinhas"
          placeholderTextColor={COLORS.textMuted}
          value={name}
          onChangeText={setName}
        />

        <Text style={styles.label}>Valor da quota (Kz)</Text>
        <TextInput
          style={styles.input}
          placeholder="0"
          placeholderTextColor={COLORS.textMuted}
          keyboardType="numeric"
          value={amount}
          onChangeText={setAmount}
        />

        <Text style={styles.label}>Frequência</Text>
        <View style={styles.freqRow}>
          <Pressable style={[styles.freqChip, frequency === 'semanal' && styles.freqChipActive]} onPress={() => setFrequency('semanal')}>
            <Text style={[styles.freqChipText, frequency === 'semanal' && styles.freqChipTextActive]}>Semanal</Text>
          </Pressable>
          <Pressable style={[styles.freqChip, frequency === 'mensal' && styles.freqChipActive]} onPress={() => setFrequency('mensal')}>
            <Text style={[styles.freqChipText, frequency === 'mensal' && styles.freqChipTextActive]}>Mensal</Text>
          </Pressable>
        </View>

        <Text style={styles.label}>Participantes, na ordem em que recebem</Text>
        {members.map((member, index) => (
          <View key={index} style={styles.memberRow}>
            <Text style={styles.memberOrder}>{index + 1}º</Text>
            <TextInput
              style={styles.memberInput}
              placeholder={member.isMe ? 'O teu nome' : 'Nome da participante'}
              placeholderTextColor={COLORS.textMuted}
              value={member.name}
              onChangeText={(v) => updateMemberName(index, v)}
            />
            {member.isMe && <Text style={styles.meTag}>tu</Text>}
            {!member.isMe && members.length > 1 && (
              <Pressable onPress={() => removeMember(index)} hitSlop={8}>
                <X color={COLORS.textMuted} size={18} />
              </Pressable>
            )}
          </View>
        ))}

        <Pressable style={styles.addMemberBtn} onPress={addMember}>
          <Plus color={COLORS.primary} size={16} />
          <Text style={styles.addMemberText}>Adicionar participante</Text>
        </Pressable>

        <Pressable style={[styles.saveBtn, !canSave && styles.saveBtnDisabled]} onPress={handleSave} disabled={!canSave || saving}>
          <Text style={styles.saveBtnText}>{saving ? 'A criar...' : 'Criar kixikila'}</Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: 20, paddingTop: 4, paddingBottom: 40, gap: 6 },
  label: { color: COLORS.textMuted, fontSize: 13, marginTop: 14, marginBottom: 6 },
  input: { backgroundColor: COLORS.surface, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 14, fontSize: 16, color: '#FFFFFF' },
  freqRow: { flexDirection: 'row', gap: 10 },
  freqChip: { flex: 1, backgroundColor: COLORS.surface, borderRadius: 12, paddingVertical: 12, alignItems: 'center' },
  freqChipActive: { backgroundColor: COLORS.primary },
  freqChipText: { color: COLORS.textMuted, fontSize: 14, fontWeight: '600' },
  freqChipTextActive: { color: '#FFFFFF' },
  memberRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 },
  memberOrder: { color: COLORS.textMuted, fontSize: 13, width: 24 },
  memberInput: { flex: 1, backgroundColor: COLORS.surface, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 12, fontSize: 14, color: '#FFFFFF' },
  meTag: { color: COLORS.accent, fontSize: 12, fontWeight: '700' },
  addMemberBtn: { flexDirection: 'row', gap: 6, alignItems: 'center', paddingVertical: 10 },
  addMemberText: { color: COLORS.primary, fontSize: 13, fontWeight: '600' },
  saveBtn: { backgroundColor: COLORS.primary, borderRadius: 12, paddingVertical: 16, alignItems: 'center', marginTop: 20 },
  saveBtnDisabled: { backgroundColor: COLORS.surface },
  saveBtnText: { color: '#FFFFFF', fontSize: 16, fontWeight: '600' },
});