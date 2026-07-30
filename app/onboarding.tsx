import { COLORS } from '@/src/constants/colors';
import { completeOnboarding, saveBusinessInfo } from '@/src/repositories/settings.repository';
import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

export default function Onboarding() {
  const [businessName, setBusinessName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [saving, setSaving] = useState(false);

  const canContinue = businessName.trim().length > 0;

  async function handleContinue() {
    if (!canContinue || saving) return;

    setSaving(true);
    await saveBusinessInfo(businessName.trim(), ownerName.trim() || undefined);
    await completeOnboarding();
    router.replace('/(tabs)');
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={styles.content}>
        <Text style={styles.title}>Bem-vinda! 👋</Text>
        <Text style={styles.subtitle}>Como se chama o teu negócio?</Text>

        <TextInput
          style={styles.input}
          placeholder="Ex: Loja da Maria"
          placeholderTextColor="#8A8A8A"
          value={businessName}
          onChangeText={setBusinessName}
          autoFocus
        />

        <Text style={styles.subtitleSmall}>O teu nome (opcional)</Text>
        <TextInput
          style={styles.input}
          placeholder="Ex: Maria João"
          placeholderTextColor="#8A8A8A"
          value={ownerName}
          onChangeText={setOwnerName}
        />
      </View>

      <Pressable
        style={[styles.button, !canContinue && styles.buttonDisabled]}
        onPress={handleContinue}
        disabled={!canContinue || saving}
      >
        <Text style={styles.buttonText}>{saving ? 'A guardar...' : 'Começar'}</Text>
      </Pressable>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
    justifyContent: 'space-between',
    padding: 24,
    paddingTop: 80,
    paddingBottom: 40,
  },
  content: {
    gap: 8,
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    color: '#FFFFFF',
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 16,
    color: '#8A8A8A',
    marginBottom: 12,
  },
  subtitleSmall: {
    fontSize: 14,
    color: '#8A8A8A',
    marginTop: 16,
    marginBottom: 8,
  },
  input: {
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 16,
    color: '#FFFFFF',
  },
  button: {
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: 'center',
  },
  buttonDisabled: {
    backgroundColor: COLORS.surface,
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
});