import { ArrowRight } from 'lucide-react-native';
import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { DismissKeyboardView } from '@/src/components/DismissKeyboardView';
import { ProfilePhotoPicker } from '@/src/components/ProfilePhotoPicker';
import theme from '@/src/constants/theme';
import {
  completeOnboarding,
  saveBusinessInfo,
  setProfilePhoto,
  setAccountCreatedAt,
} from '@/src/repositories/settings.repository';
import { router } from 'expo-router';

export default function Onboarding() {
  const [businessName, setBusinessName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [saving, setSaving] = useState(false);
  const [businessPhoto, setBusinessPhoto] = useState<string | null>(null);
  const [businessError, setBusinessError] = useState('');
  const [ownerError, setOwnerError] = useState('');

  // Regex estrita permitindo apenas letras (com acentuação), espaços e apóstrofos (sem números ou símbolos)
  const textOnlyRegex = /^[A-Za-zÀ-ÖØ-öø-ÿ'\s]*$/;

  // Sanitizador genérico: remove tudo o que não seja letra, espaço ou apóstrofo
  const sanitizeTextInput = (text: string) => {
    return text.replace(/[^A-Za-zÀ-ÖØ-öø-ÿ'\s]/g, '');
  };

  const handleBusinessNameChange = (text: string) => {
    const cleaned = sanitizeTextInput(text);
    setBusinessName(cleaned);

    const trimmed = cleaned.trim();
    if (trimmed.length > 0 && trimmed.length < 2) {
      setBusinessError('O nome do negócio deve ter pelo menos 2 caracteres.');
    } else {
      setBusinessError('');
    }
  };

  const handleOwnerNameChange = (text: string) => {
    const cleaned = sanitizeTextInput(text);
    setOwnerName(cleaned);

    const trimmed = cleaned.trim();
    if (trimmed.length > 0 && trimmed.length < 2) {
      setOwnerError('O nome deve ter pelo menos 2 caracteres.');
    } else {
      setOwnerError('');
    }
  };

  const canContinue = businessName.trim().length >= 2 && !businessError && !ownerError;

  async function handleContinue() {
    if (!canContinue || saving) return;

    setSaving(true);
    try {
      const cleanBusiness = businessName.trim().replace(/\s+/g, ' ');
      const cleanOwner = ownerName.trim().replace(/\s+/g, ' ');

      await saveBusinessInfo(cleanBusiness, cleanOwner || undefined);
      if (businessPhoto) await setProfilePhoto(businessPhoto);
      await setAccountCreatedAt(new Date());
      await completeOnboarding();
      router.replace('/(tabs)');
    } catch (err) {
      console.log('Erro ao guardar onboarding:', err);
      setSaving(false);
    }
  }

  return (
    <DismissKeyboardView>
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 20}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.content}>
            {/* Foto do Negócio (opcional) */}
            <View style={{ alignItems: 'center' }}>
              <ProfilePhotoPicker photoUri={businessPhoto} onChange={setBusinessPhoto} size={96} />
            </View>
            <Text style={styles.photoHint}>Foto do negócio (opcional)</Text>

            {/* Cabeçalho */}
            <Text style={styles.title}>Bem-vinda ao SmartZunga</Text>
            <Text style={styles.subtitle}>Vamos organizar o teu negócio rápido.</Text>

            {/* Campo 1: Nome do Negócio */}
            <View style={styles.inputGroup}>
              <Text style={styles.label}>Nome do Negócio</Text>
              <TextInput
                style={[styles.input, !!businessError && styles.inputError]}
                placeholder="Ex: Banca da Maria"
                placeholderTextColor={theme.colors.placeholder}
                value={businessName}
                onChangeText={handleBusinessNameChange}
                maxLength={50}
                autoCapitalize="words"
                autoCorrect={false}
                autoFocus
              />
              {businessError ? (
                <Text style={styles.errorText}>{businessError}</Text>
              ) : null}
            </View>

            {/* Campo 2: O Teu Nome */}
            <View style={styles.inputGroup}>
              <Text style={styles.label}>O Teu Nome (Não é obrigatório)</Text>
              <TextInput
                style={[styles.input, !!ownerError && styles.inputError]}
                placeholder="Como gostas de ser chamada?"
                placeholderTextColor={theme.colors.placeholder}
                value={ownerName}
                onChangeText={handleOwnerNameChange}
                maxLength={50}
                autoCapitalize="words"
                autoCorrect={false}
              />
              {ownerError ? (
                <Text style={styles.errorText}>{ownerError}</Text>
              ) : null}
            </View>
          </View>

          {/* Botão de Ação Inferior */}
          <View style={styles.footer}>
            <Pressable
              style={({ pressed }) => [
                styles.button,
                (!canContinue || saving) && styles.buttonDisabled,
                pressed && canContinue && !saving && styles.buttonPressed,
              ]}
              onPress={handleContinue}
              disabled={!canContinue || saving}
            >
              <Text
                style={[
                  styles.buttonText,
                  (!canContinue || saving) && styles.buttonTextDisabled,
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
          </View>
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
    width: 56,
    height: 56,
    borderRadius: theme.rounded.full,
    backgroundColor: theme.colors.secondary,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: theme.spacing.stackMd,
    padding: theme.spacing.stackSm,
  },
  iconImage: {
    width: '100%',
    height: '100%',
  },
  photoHint: { fontSize: 12, color: theme.colors.onSurfaceVariant, textAlign: 'center', marginTop: 8, marginBottom: 4 },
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
  inputError: {
    borderColor: theme.colors.error,
  },
  errorText: {
    ...theme.typography.labelBold,
    color: theme.colors.error,
    fontSize: 12,
    marginTop: 6,
  },
  footer: {
    marginTop: theme.spacing.stackLg,
    paddingBottom: Platform.OS === 'ios' ? 10 : 0,
  },
  button: {
    height: 56,
    backgroundColor: theme.colors.primary,
    borderRadius: theme.rounded.full,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: theme.spacing.stackSm,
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