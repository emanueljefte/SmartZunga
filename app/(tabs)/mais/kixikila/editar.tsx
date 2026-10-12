import { AppAlertModal } from '@/src/components/AppAlertModal';
import { ScreenHeader } from '@/src/components/ScreenHeader';
import { theme } from '@/src/constants/theme';
import { db } from '@/src/db/client';
import { KixikilaRepository } from '@/src/repositories/kixikila.repository';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

const kixikilaRepo = new KixikilaRepository(db);

export default function EditarKixikila() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [name, setName] = useState('');
  const [frequency, setFrequency] = useState<'semanal' | 'mensal'>('mensal');
  const [initialFrequency, setInitialFrequency] = useState<'semanal' | 'mensal'>('mensal');
  const [canEditStructure, setCanEditStructure] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Estado unificado do AppAlertModal
  const [alertVisible, setAlertVisible] = useState(false);
  const [alertConfig, setAlertConfig] = useState<{
    title: string;
    message: string;
    type?: 'success' | 'warning' | 'danger' | 'info';
    onConfirm?: () => void;
  }>({ title: '', message: '' });

  useEffect(() => {
    let isMounted = true;

    async function loadData() {
      try {
        const detail = await kixikilaRepo.getGroupDetail(id);
        const editable = await kixikilaRepo.canEditStructure(id);

        if (isMounted && detail?.group) {
          setName(detail.group.name);
          setFrequency(detail.group.frequency);
          setInitialFrequency(detail.group.frequency);
          setCanEditStructure(editable);
        }
      } catch {
        showAlert({
          title: 'Erro',
          message: 'Não foi possível carregar os detalhes do grupo.',
          type: 'danger',
        });
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    loadData();

    return () => {
      isMounted = false;
    };
  }, [id]);

  function showAlert(config: {
    title: string;
    message: string;
    type?: 'success' | 'warning' | 'danger' | 'info';
    onConfirm?: () => void;
  }) {
    setAlertConfig(config);
    setAlertVisible(true);
  }

  async function executeSave(resetRounds: boolean = false) {
    setSaving(true);
    try {
      if (resetRounds) {
        await kixikilaRepo.updateGroupFrequencyAndResetRounds(id, {
          name: name.trim(),
          frequency,
        });
      } else {
        await kixikilaRepo.updateGroupMeta(id, { name: name.trim(), frequency });
      }
      router.back();
    } catch {
      setSaving(false);
      showAlert({
        title: 'Erro',
        message: 'Não foi possível guardar as alterações.',
        type: 'danger',
      });
    }
  }

  function handleSave() {
    if (!name.trim() || saving) return;

    const frequencyChanged = frequency !== initialFrequency;

    if (frequencyChanged && !canEditStructure) {
      showAlert({
        title: 'Reiniciar Ciclo da Kixikila?',
        message: `Alterar a frequência para "${frequency.toUpperCase()}" vai recalcular as próximas rondas e reiniciar o progresso do ciclo atual para ajustar o novo calendário de entregas.`,
        type: 'warning',
        onConfirm: () => executeSave(true),
      });
    } else {
      executeSave(false);
    }
  }

  if (loading) {
    return (
      <View style={styles.container}>
        <ScreenHeader title="Editar Kixikila" />
        <View style={styles.center}>
          <ActivityIndicator size="large" color={theme.colors.primary} />
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScreenHeader title="Editar Kixikila" />
      <View style={styles.content}>
        <Text style={styles.label}>Nome do grupo</Text>
        <TextInput
          style={styles.input}
          value={name}
          onChangeText={setName}
          placeholder="Ex: Kixikila da Família"
          placeholderTextColor={theme.colors.onSurfaceVariant}
          returnKeyType="done"
          onSubmitEditing={handleSave}
        />

        <Text style={styles.label}>Frequência</Text>
        <View style={styles.freqRow}>
          <Pressable
            style={({ pressed }) => [
              styles.freqChip,
              frequency === 'semanal' && styles.freqChipActive,
              pressed && { opacity: 0.8 },
            ]}
            onPress={() => setFrequency('semanal')}
          >
            <Text
              style={[
                styles.freqChipText,
                frequency === 'semanal' && styles.freqChipTextActive,
              ]}
            >
              Semanal
            </Text>
          </Pressable>

          <Pressable
            style={({ pressed }) => [
              styles.freqChip,
              frequency === 'mensal' && styles.freqChipActive,
              pressed && { opacity: 0.8 },
            ]}
            onPress={() => setFrequency('mensal')}
          >
            <Text
              style={[
                styles.freqChipText,
                frequency === 'mensal' && styles.freqChipTextActive,
              ]}
            >
              Mensal
            </Text>
          </Pressable>
        </View>

        {frequency !== initialFrequency && !canEditStructure ? (
          <Text style={[styles.hint, styles.warningHint]}>
            ⚠️️ Atenção: Como esta Kixikila já tem histórico, alterar a frequência vai reiniciar o progresso das rondas atuais para recalcular as datas de pagamento.
          </Text>
        ) : (
          <Text style={styles.hint}>
            A ordem dos participantes e o valor da quota não podem ser alterados depois da primeira contribuição registada.
          </Text>
        )}

        <Pressable
          style={({ pressed }) => [
            styles.saveBtn,
            (!name.trim() || saving) && styles.saveBtnDisabled,
            pressed && name.trim() && !saving && { opacity: 0.9 },
          ]}
          onPress={handleSave}
          disabled={!name.trim() || saving}
        >
          <Text style={styles.saveBtnText}>
            {saving ? 'A guardar...' : 'Guardar'}
          </Text>
        </Pressable>
      </View>

      {/* Modal Personalizado */}
      <AppAlertModal
        visible={alertVisible}
        title={alertConfig.title}
        message={alertConfig.message}
        type={alertConfig.type}
        onCancel={() => setAlertVisible(false)}
        onConfirm={() => {
          setAlertVisible(false);
          alertConfig.onConfirm?.();
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.background },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  content: { padding: 20, gap: 6 },
  label: { color: theme.colors.onSurfaceVariant, fontSize: 13, marginTop: 14, marginBottom: 6 },
  input: {
    backgroundColor: theme.colors.surfaceContainerLow,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 16,
    color: theme.colors.onSurface,
  },
  freqRow: { flexDirection: 'row', gap: 10 },
  freqChip: {
    flex: 1,
    backgroundColor: theme.colors.surfaceContainerLow,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  freqChipActive: { backgroundColor: theme.colors.primary },
  freqChipText: { color: theme.colors.onSurfaceVariant, fontSize: 14, fontWeight: '600' },
  freqChipTextActive: { color: theme.colors.onPrimary },
  hint: { color: theme.colors.onSurfaceVariant, fontSize: 12, marginTop: 12, fontStyle: 'italic' },
  warningHint: {
    color: theme.colors.error ?? '#BA1A1A',
    fontWeight: '600',
    fontStyle: 'normal',
  },
  saveBtn: {
    backgroundColor: theme.colors.primary,
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 24,
  },
  saveBtnDisabled: { opacity: 0.5 },
  saveBtnText: { color: theme.colors.onPrimary, fontSize: 16, fontWeight: '600' },
});