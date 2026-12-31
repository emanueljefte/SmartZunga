import { DismissKeyboardView } from '@/src/components/DismissKeyboardView';
import { theme } from '@/src/constants/theme';
import { db } from '@/src/db/client';
import { products } from '@/src/db/schema';
import { loginAccount } from '@/src/services/auth.service';
import { pullAllData } from '@/src/sync/sync-engine';
import { router, useLocalSearchParams } from 'expo-router';
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  Lock,
  ShieldCheck,
  Smartphone
} from 'lucide-react-native';
import { useState } from 'react';
import {
  ActivityIndicator,
  Alert, Image, KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View
} from 'react-native';

const Icon = require('@/assets/images/icon-small.png')

export default function Login() {
  const { returnTo } = useLocalSearchParams<{ returnTo?: string }>();
  const [phone, setPhone] = useState('');
  const [pin, setPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [saving, setSaving] = useState(false);

  // Validação: Telefone Angolano (pelo menos 9 dígitos) e PIN (pelo menos 4 dígitos)
  const canSubmit = phone.trim().length >= 9 && pin.length >= 4;

  async function handleLogin() {
    if (!canSubmit || saving) return;
    setSaving(true);
    try {
      await loginAccount(`+244${phone.trim()}`, pin);

      if (returnTo === 'reset-pin') {
        router.replace('/(tabs)/mais/definicoes/criar-pin?mode=trocar-esquecido');
      } else {
        // Telemóvel sem dados (instalação nova): oferece trazer a cópia da nuvem.
        const localProducts = await db.$count(products);
        if (localProducts === 0) {
          Alert.alert(
            'Restaurar os teus dados?',
            'Este telemóvel ainda não tem dados. Queres trazer da nuvem o que tinhas guardado?',
            [
              { text: 'Agora não', style: 'cancel', onPress: () => router.replace('/(tabs)/mais/conta') },
              {
                text: 'Restaurar',
                onPress: async () => {
                  const r = await pullAllData();
                  Alert.alert(
                    'Restaurar',
                    r.error ?? `${r.restored} registos restaurados.` + (r.failed > 0 ? ` ${r.failed} não foi possível restaurar.` : '')
                  );
                  router.replace('/(tabs)/mais/conta');
                },
              },
            ]
          );
        } else {
          router.replace('/(tabs)/mais/conta');
        }
      }
    } catch (err) {
      Alert.alert('Erro de Acesso', err instanceof Error ? err.message : 'Número de telefone ou PIN incorretos.');
      setSaving(false);
    }
  }

  return (
    <DismissKeyboardView>
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {/* Botão de Voltar Discreto no Topo */}
        <View style={styles.topBar}>
          <Pressable style={styles.backBtn} onPress={() => router.back()} hitSlop={12}>
            <ArrowLeft size={22} color={theme.colors.onBackground} />
          </Pressable>
        </View>

        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* 1. Brand Header (Ícone + Nome do App + Subtítulo) */}
          <View style={styles.brandContainer}>
            <View style={styles.logoBadge}>
              <Image source={Icon} style={{ objectFit: 'contain', width: 79 }} />
            </View>
            <Text style={styles.brandTitle}>SmartZunga</Text>
            <Text style={styles.brandSubtitle}>Acesso rápido às suas vendas.</Text>
          </View>

          {/* 2. Form Inputs */}
          <View style={styles.formContainer}>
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
                  onChangeText={setPhone}
                  maxLength={9}
                />
                <Smartphone size={20} color={theme.colors.outline} style={styles.inputRightIcon} />
              </View>
            </View>

            {/* Input: PIN de Acesso */}
            <View style={styles.inputGroup}>
              <Text style={styles.label}>PIN de Acesso</Text>
              <View style={styles.inputWrapper}>
                <Lock size={20} color={theme.colors.outline} style={styles.inputLeftIcon} />
                <TextInput
                  style={styles.inputPin}
                  placeholder="• • • •"
                  placeholderTextColor={theme.colors.placeholder}
                  keyboardType="number-pad"
                  secureTextEntry={!showPin}
                  value={pin}
                  onChangeText={setPin}
                  maxLength={6}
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
            </View>

            {/* Link: Esqueceu o PIN */}
            <Pressable
              style={styles.forgotBtn}
              onPress={() => Alert.alert('Recuperar PIN', 'Entre em contacto com o suporte para redefinir o seu PIN.')}
            >
              <Text style={styles.forgotBtnText}>Esqueceu o PIN?</Text>
            </Pressable>
          </View>

          {/* 3. Ações Principais (Botões de Entrada e Registo) */}
          <View style={styles.actionContainer}>
            <Pressable
              style={[styles.primaryBtn, !canSubmit && styles.btnDisabled]}
              onPress={handleLogin}
              disabled={!canSubmit || saving}
            >
              {saving ? (
                <ActivityIndicator color={theme.colors.onPrimary} />
              ) : (
                <>
                  <Text style={styles.primaryBtnText}>Entrar</Text>
                  <ArrowRight size={20} color={theme.colors.onPrimary} />
                </>
              )}
            </Pressable>

            <Pressable
              style={styles.secondaryBtn}
              onPress={() => router.replace('/(tabs)/mais/conta/register')}
            >
              <Text style={styles.secondaryBtnText}>Criar Conta</Text>
            </Pressable>
          </View>

          {/* 4. Rodapé de Segurança */}
          <View style={styles.securityFooter}>
            <ShieldCheck size={16} color={theme.colors.outline} />
            <Text style={styles.securityFooterText}>Ambiente Seguro e Criptografado</Text>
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
    paddingTop: theme.spacing.stackLg,
    paddingBottom: 40,
    justifyContent: 'center',
  },
  brandContainer: {
    alignItems: 'center',
    marginBottom: theme.spacing.stackLg * 1.5,
  },
  logoBadge: {
    width: 80,
    height: 80,
    borderRadius: theme.rounded.lg,
    backgroundColor: theme.colors.surfaceContainerLow,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
    marginBottom: theme.spacing.stackMd,
  },
  brandTitle: {
    ...theme.typography.headlineLg,
    color: theme.colors.onBackground,
    fontSize: 32,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  brandSubtitle: {
    ...theme.typography.bodyLg,
    color: theme.colors.onSurfaceVariant,
    fontSize: 16,
    marginTop: 4,
  },
  formContainer: {
    gap: theme.spacing.stackLg,
    marginBottom: theme.spacing.stackLg,
  },
  inputGroup: {
    gap: theme.spacing.stackSm,
  },
  label: {
    ...theme.typography.labelBold,
    color: theme.colors.onBackground,
    fontSize: 14,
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
  forgotBtn: {
    alignSelf: 'flex-end',
    marginTop: -theme.spacing.stackSm,
  },
  forgotBtnText: {
    ...theme.typography.labelBold,
    color: theme.colors.primary,
    fontSize: 13,
  },
  actionContainer: {
    gap: theme.spacing.stackMd,
    marginTop: theme.spacing.stackMd,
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
    marginTop: theme.spacing.stackLg * 1.5,
  },
  securityFooterText: {
    ...theme.typography.bodyMd,
    color: theme.colors.outline,
    fontSize: 12,
  },
});