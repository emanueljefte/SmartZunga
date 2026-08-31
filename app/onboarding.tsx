import { DismissKeyboardView } from '@/src/components/DismissKeyboardView';
import { theme } from '@/src/constants/theme';
import { completeOnboarding, saveBusinessInfo, setAccountCreatedAt } from '@/src/repositories/settings.repository';
import { router } from 'expo-router';
import { ArrowRight } from 'lucide-react-native';
import { useState } from 'react';
import {
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

const Icon = require('@/assets/images/icon.png')

export default function Onboarding() {
  const [businessName, setBusinessName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [saving, setSaving] = useState(false);

  const canContinue = businessName.trim().length > 0;

  async function handleContinue() {
    if (!canContinue || saving) return;

    setSaving(true);
    try {
      await saveBusinessInfo(businessName.trim(), ownerName.trim() || undefined);
      await setAccountCreatedAt(new Date());
      await completeOnboarding();
      router.replace('/(tabs)');
    } catch (err) {
      console.log(err);
      setSaving(false);
    }
  }

  return (
    <DismissKeyboardView>
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.content}>
            {/* Ícone de aceno superior */}
            <View style={styles.badgeIcon}>
              <Image source={Icon} style={{ objectFit: 'contain', width: 75 }} />
            </View>

            {/* Cabeçalho com vocabulário direto */}
            <Text style={styles.title}>Bem-vinda ao SmartZunga</Text>
            <Text style={styles.subtitle}>Vamos organizar o teu negócio rápido.</Text>

            {/* Campo 1: Nome do Negócio */}
            <View style={styles.inputGroup}>
              <Text style={styles.label}>Nome do Negócio</Text>
              <TextInput
                style={styles.input}
                placeholder="Ex: Banca da Maria"
                placeholderTextColor={theme.colors.outline}
                value={businessName}
                onChangeText={setBusinessName}
                autoFocus
              />
            </View>

            {/* Campo 2: Seu Nome */}
            <View style={styles.inputGroup}>
              <Text style={styles.label}>O Teu Nome (Não é obrigatório)</Text>
              <TextInput
                style={styles.input}
                placeholder="Como gostas de ser chamada?"
                placeholderTextColor={theme.colors.outline}
                value={ownerName}
                onChangeText={setOwnerName}
              />
            </View>
          </View>

          {/* Botão de Ação Inferior (Fat-Finger Friendly - 56px de altura) */}
          <Pressable
            style={({ pressed }) => [
              styles.button,
              !canContinue && styles.buttonDisabled,
              pressed && canContinue && styles.buttonPressed,
            ]}
            onPress={handleContinue}
            disabled={!canContinue || saving}
          >
            <Text
              style={[
                styles.buttonText,
                !canContinue && styles.buttonTextDisabled,
              ]}
            >
              {saving ? 'A guardar...' : 'Começar Agora'}
            </Text>
            {!saving && (
              <ArrowRight
                size={20}
                color={canContinue ? theme.colors.onPrimary : theme.colors.outline}
              />
            )}
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </DismissKeyboardView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'space-between',
    paddingHorizontal: theme.spacing.marginMobile,
    paddingTop: theme.spacing.stackLg * 2,
    paddingBottom: theme.spacing.stackLg,
  },
  content: {
    flex: 1,
  },
  badgeIcon: {
    width: 48,
    height: 48,
    borderRadius: theme.rounded.full,
    backgroundColor: theme.colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: theme.spacing.stackMd,
  },
  title: {
    ...theme.typography.headlineLg,
    color: theme.colors.onBackground,
    marginBottom: theme.spacing.stackSm,
  },
  subtitle: {
    ...theme.typography.bodyLg,
    color: theme.colors.onSurfaceVariant,
    marginBottom: theme.spacing.stackLg * 1.5,
  },
  inputGroup: {
    marginBottom: theme.spacing.stackLg,
  },
  label: {
    ...theme.typography.labelBold,
    color: theme.colors.onBackground,
    marginBottom: theme.spacing.stackSm,
  },
  input: {
    ...theme.typography.bodyLg,
    color: theme.colors.onBackground,
    backgroundColor: theme.colors.surfaceContainer,
    borderRadius: theme.rounded.default,
    paddingHorizontal: theme.spacing.stackMd,
    paddingVertical: theme.spacing.stackMd,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
    minHeight: theme.spacing.touchTargetMin,
  },
  button: {
    height: 56,
    backgroundColor: theme.colors.primary,
    borderRadius: theme.rounded.full,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: theme.spacing.stackSm,
    marginBottom: theme.spacing.touchTargetMin,
  },
  buttonDisabled: {
    backgroundColor: theme.colors.surfaceContainerHigh,
  },
  buttonPressed: {
    opacity: 0.9,
  },
  buttonText: {
    ...theme.typography.mobileAction,
    color: theme.colors.onPrimary,
  },
  buttonTextDisabled: {
    color: theme.colors.outline,
  },
});