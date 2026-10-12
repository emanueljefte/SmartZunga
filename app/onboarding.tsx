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

import { DismissKeyboardView } from '@/src/components/DismissKeyboardView';
import theme from '@/src/constants/theme';
import {
  completeOnboarding,
  saveBusinessInfo,
  setAccountCreatedAt,
} from '@/src/repositories/settings.repository';
import { router } from 'expo-router';

const Icon = require('@/assets/images/icon.png');

export default function Onboarding() {
  const [businessName, setBusinessName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  // Regex estrita permitindo apenas letras (incluindo acentuação em português) e espaços/apóstrofos
  const nameRegex = /^[A-Za-zÀ-ÖØ-öø-ÿ'\s]*$/;

  const handleNameChange = (text: string) => {
    // Remove imediatamente números e símbolos não permitidos enquanto escreve
    const filteredText = text.replace(/[^A-Za-zÀ-ÖØ-öø-ÿ'\s]/g, '');
    
    setOwnerName(filteredText);

    const trimmed = filteredText.trim();

    if (trimmed.length === 0) {
      setErrorMessage('');
    } else if (trimmed.length < 2) {
      setErrorMessage('O nome deve ter pelo menos 2 caracteres.');
    } else {
      setErrorMessage('');
    }
  };

  const canContinue = businessName.trim().length > 0 && !errorMessage;

  async function handleContinue() {
    if (!canContinue || saving) return;

    setSaving(true);
    try {
      const cleanName = ownerName.trim().replace(/\s+/g, ' ');

      if (cleanName && cleanName.length < 2) {
        setErrorMessage('Por favor, insere um nome válido.');
        setSaving(false);
        return;
      }

      await saveBusinessInfo(businessName.trim(), cleanName || undefined);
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
            {/* Ícone do Negócio */}
            <View style={styles.badgeIcon}>
              <Image source={Icon} style={styles.iconImage} resizeMode="contain" />
            </View>

            {/* Cabeçalho */}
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

            {/* Campo 2: O Teu Nome */}
            <View style={styles.inputGroup}>
              <Text style={styles.label}>O Teu Nome (Não é obrigatório)</Text>
              <TextInput
                style={[styles.input, !!errorMessage && styles.inputError]}
                placeholder="Como gostas de ser chamada?"
                placeholderTextColor={theme.colors.outline}
                value={ownerName}
                onChangeText={handleNameChange}
                maxLength={50}
                autoCapitalize="words"
              />
              {errorMessage ? (
                <Text style={styles.errorText}>{errorMessage}</Text>
              ) : null}
            </View>
          </View>

          {/* Botão de Ação Inferior (Fat-Finger Friendly - 56px) */}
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
    backgroundColor: theme.colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: theme.spacing.stackMd,
    padding: theme.spacing.stackSm,
  },
  iconImage: {
    width: '100%',
    height: '100%',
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