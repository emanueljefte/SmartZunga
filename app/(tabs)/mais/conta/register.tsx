import { DismissKeyboardView } from '@/src/components/DismissKeyboardView';
import { theme } from '@/src/constants/theme';
import { registerAccount } from '@/src/services/auth.service';
import { router } from 'expo-router';
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  Lock,
  ShieldCheck,
  Smartphone,
  User
} from 'lucide-react-native';
import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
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

const Icon = require('@/assets/images/icon-small.png');

export default function Register() {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [saving, setSaving] = useState(false);

  // Sanitização em tempo real do Nome (apenas letras e espaços)
  function handleNameChange(text: string) {
    const cleanLetters = text.replace(/[^A-Za-zÀ-ÖØ-öø-ÿ'\s]/g, '');
    setName(cleanLetters);
  }

  // Sanitização do Telefone (apenas números, até 9 dígitos)
  function handlePhoneChange(text: string) {
    const cleanDigits = text.replace(/\D/g, '');
    if (cleanDigits.length > 0 && cleanDigits[0] !== '9') return;
    setPhone(cleanDigits);
  }

  // Sanitização do PIN (apenas números)
  function handlePinChange(text: string) {
    setPin(text.replace(/\D/g, ''));
  }

  function handleConfirmPinChange(text: string) {
    setConfirmPin(text.replace(/\D/g, ''));
  }

  // Validação: Nome (> 2 letras), Telefone (exatamente 9 dígitos a começar por 9), PIN (mínimo 6 dígitos) e confirmação idêntica
  const isPhoneValid = phone.length === 9 && phone.startsWith('9');
  const isPinValid = pin.length >= 6;
  const canSubmit =
    name.trim().length >= 2 &&
    isPhoneValid &&
    isPinValid &&
    pin === confirmPin;

  async function handleRegister() {
    if (!canSubmit || saving) return;
    setSaving(true);
    try {
      await registerAccount({ name: name.trim(), phone: `+244${phone.trim()}`, pin });
      router.replace('/(tabs)/mais/conta');
    } catch (error) {
      Alert.alert('Erro', 'Não foi possível criar a conta.');
      console.log(error);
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
        {/* Botão Voltar */}
        <View style={styles.topBar}>
          <Pressable style={styles.backBtn} onPress={() => router.back()} hitSlop={12}>
            <ArrowLeft size={22} color={theme.colors.onBackground} />
          </Pressable>
        </View>

        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          automaticallyAdjustKeyboardInsets={true}
        >
          {/* 1. Header do Brand */}
          <View style={styles.brandContainer}>
            <View style={styles.logoBadge}>
              <Image source={Icon} style={{ objectFit: 'contain', width: 75 }} />
            </View>
            <Text style={styles.brandTitle}>SmartZunga</Text>
            <Text style={styles.brandSubtitle}>Crie a sua conta para backup seguro.</Text>
          </View>

          {/* 2. Form Inputs */}
          <View style={styles.formContainer}>
            {/* Input: Nome Completo */}
            <View style={styles.inputGroup}>
              <Text style={styles.label}>Nome Comercial / Seu Nome</Text>
              <View style={styles.inputWrapper}>
                <User size={20} color={theme.colors.outline} style={styles.inputLeftIcon} />
                <TextInput
                  style={styles.input}
                  placeholder="Ex: Maria Joana"
                  placeholderTextColor={theme.colors.placeholder}
                  value={name}
                  onChangeText={handleNameChange}
                />
              </View>
            </View>

            {/* Input: Número de Telefone */}
            <View style={styles.inputGroup}>
              <Text style={styles.label}>Número de Telefone</Text>
              <View style={styles.inputWrapper}>
                <View style={styles.countryPrefix}>
                  <Text style={styles.countryPrefixText}>+244</Text>
                </View>
                <TextInput
                  style={styles.inputPhone}
                  placeholder="9XX XXX XXX"
                  placeholderTextColor={theme.colors.placeholder}
                  keyboardType="phone-pad"
                  value={phone}
                  onChangeText={handlePhoneChange}
                  maxLength={9}
                />
                <Smartphone size={20} color={theme.colors.outline} style={styles.inputRightIcon} />
              </View>
            </View>

            {/* Input: Criar PIN */}
            <View style={styles.inputGroup}>
              <Text style={styles.label}>Criar PIN de Acesso (Mín. 6 dígitos)</Text>
              <View style={styles.inputWrapper}>
                <Lock size={20} color={theme.colors.outline} style={styles.inputLeftIcon} />
                <TextInput
                  style={styles.inputPin}
                  placeholder="• • • • • •"
                  placeholderTextColor={theme.colors.placeholder}
                  keyboardType="number-pad"
                  secureTextEntry={!showPin}
                  value={pin}
                  onChangeText={handlePinChange}
                  maxLength={8}
                />
                <Pressable
                  onPress={() => setShowPin(!showPin)}
                  style={styles.togglePinBtn}
                  hitSlop={10}
                >
                  {showPin ? (
                    <EyeOff size={20} color={theme.colors.outline} />
                  ) : (
                    <Eye size={20} color={theme.colors.outline} />
                  )}
                </Pressable>
              </View>
              {pin.length > 0 && pin.length < 6 && (
                <Text style={styles.errorHintText}>O PIN deve ter pelo menos 6 dígitos.</Text>
              )}
            </View>

            {/* Input: Confirmar PIN */}
            <View style={styles.inputGroup}>
              <Text style={styles.label}>Confirmar PIN de Acesso</Text>
              <View style={styles.inputWrapper}>
                <Lock size={20} color={theme.colors.outline} style={styles.inputLeftIcon} />
                <TextInput
                  style={styles.inputPin}
                  placeholder="• • • • • •"
                  placeholderTextColor={theme.colors.placeholder}
                  keyboardType="number-pad"
                  secureTextEntry={!showPin}
                  value={confirmPin}
                  onChangeText={handleConfirmPinChange}
                  maxLength={8}
                />
              </View>
              {pin.length >= 6 && confirmPin.length > 0 && pin !== confirmPin && (
                <Text style={styles.errorHintText}>Os PINs introduzidos não coincidem.</Text>
              )}
            </View>
          </View>

          {/* 3. Ações */}
          <View style={styles.actionContainer}>
            <Pressable
              style={[styles.primaryBtn, !canSubmit && styles.btnDisabled]}
              onPress={handleRegister}
              disabled={!canSubmit || saving}
            >
              {saving ? (
                <ActivityIndicator color={theme.colors.onPrimary} />
              ) : (
                <>
                  <Text style={styles.primaryBtnText}>Criar Conta Cloud</Text>
                  <ArrowRight size={20} color={theme.colors.onPrimary} />
                </>
              )}
            </Pressable>

            <Pressable
              style={styles.secondaryBtn}
              onPress={() => router.replace('/(tabs)/mais/conta/login')}
            >
              <Text style={styles.secondaryBtnText}>Já Tenho Conta</Text>
            </Pressable>
          </View>

          {/* 4. Rodapé */}
          <View style={styles.securityFooter}>
            <ShieldCheck size={16} color={theme.colors.outline} />
            <Text style={styles.securityFooterText}>Dados Protegidos e Criptografados</Text>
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
  topBar: {
    paddingHorizontal: theme.spacing.marginMobile,
    paddingTop: theme.spacing.stackLg,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: theme.rounded.full,
    backgroundColor: theme.colors.surfaceContainerLow,
    justifyContent: 'center',
    alignItems: 'center',
  },
  content: {
    paddingHorizontal: theme.spacing.marginMobile,
    paddingTop: theme.spacing.stackMd,
    paddingBottom: 40,
  },
  brandContainer: {
    alignItems: 'center',
    marginBottom: theme.spacing.stackLg,
  },
  logoBadge: {
    width: 72,
    height: 72,
    borderRadius: theme.rounded.lg,
    backgroundColor: theme.colors.surfaceContainerLow,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
    marginBottom: theme.spacing.stackSm,
  },
  brandTitle: {
    ...theme.typography.headlineLg,
    color: theme.colors.onBackground,
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  brandSubtitle: {
    ...theme.typography.bodyLg,
    color: theme.colors.onSurfaceVariant,
    fontSize: 15,
    marginTop: 2,
    textAlign: 'center',
  },
  formContainer: {
    gap: theme.spacing.stackMd,
    marginBottom: theme.spacing.stackLg,
  },
  inputGroup: {
    gap: theme.spacing.stackSm,
  },
  label: {
    ...theme.typography.labelBold,
    color: theme.colors.onBackground,
    fontSize: 13,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.surfaceContainerLow,
    borderRadius: theme.rounded.md,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
    height: 56,
    paddingHorizontal: theme.spacing.stackMd,
  },
  countryPrefix: {
    paddingRight: theme.spacing.stackSm,
    borderRightWidth: 1,
    borderRightColor: theme.colors.outlineVariant,
    marginRight: theme.spacing.stackSm,
  },
  countryPrefixText: {
    ...theme.typography.labelBold,
    color: theme.colors.onBackground,
    fontSize: 16,
  },
  input: {
    flex: 1,
    ...theme.typography.bodyLg,
    color: theme.colors.onBackground,
    fontSize: 15,
    height: '100%',
    paddingLeft: theme.spacing.stackSm,
  },
  inputPhone: {
    flex: 1,
    ...theme.typography.bodyLg,
    color: theme.colors.onBackground,
    fontSize: 16,
    height: '100%',
  },
  inputPin: {
    flex: 1,
    ...theme.typography.bodyLg,
    color: theme.colors.onBackground,
    fontSize: 18,
    letterSpacing: 4,
    height: '100%',
    paddingLeft: theme.spacing.stackSm,
  },
  inputLeftIcon: {
    marginRight: 4,
  },
  inputRightIcon: {
    marginLeft: theme.spacing.stackSm,
  },
  togglePinBtn: {
    padding: 6,
  },
  errorHintText: {
    ...theme.typography.bodyMd,
    color: theme.colors.error,
    fontSize: 12,
    marginTop: 2,
  },
  actionContainer: {
    gap: theme.spacing.stackMd,
    marginTop: theme.spacing.stackSm,
  },
  primaryBtn: {
    height: 56,
    backgroundColor: theme.colors.primary,
    borderRadius: theme.rounded.full,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    elevation: 2,
  },
  btnDisabled: {
    opacity: 0.5,
  },
  primaryBtnText: {
    ...theme.typography.mobileAction,
    color: theme.colors.onPrimary,
    fontSize: 16,
    fontWeight: '700',
  },
  secondaryBtn: {
    height: 56,
    backgroundColor: 'transparent',
    borderRadius: theme.rounded.full,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
    justifyContent: 'center',
    alignItems: 'center',
  },
  secondaryBtnText: {
    ...theme.typography.mobileAction,
    color: theme.colors.onBackground,
    fontSize: 16,
    fontWeight: '600',
  },
  securityFooter: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
    marginTop: theme.spacing.stackLg,
  },
  securityFooterText: {
    ...theme.typography.bodyMd,
    color: theme.colors.outline,
    fontSize: 12,
  },
});