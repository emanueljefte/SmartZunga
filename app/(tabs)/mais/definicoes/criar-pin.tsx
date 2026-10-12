import { theme } from '@/src/constants/theme';
import {
  changePin,
  removePin,
  savePin,
  setLockEnabled,
  verifyPin,
} from '@/src/services/security.service';
import { router, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, Fingerprint, Lock, X } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const PIN_LENGTH = 4;

export default function CriarPin() {
  const insets = useSafeAreaInsets();
  const { mode } = useLocalSearchParams<{ mode?: 'trocar' | 'trocar-esquecido' | 'remover' }>();

  const isChanging = mode === 'trocar';
  const isRemoving = mode === 'remover';

  // Se for remover ou trocar, o primeiro passo é sempre confirmar o 'atual'
  const [step, setStep] = useState<'atual' | 'definir' | 'confirmar'>(
    isChanging || isRemoving ? 'atual' : 'definir'
  );
  const [oldPin, setOldPin] = useState('');
  const [firstPin, setFirstPin] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  async function handleDigit(digit: string) {
    if (pin.length >= PIN_LENGTH || error) return;
    const newPin = pin + digit;
    setPin(newPin);

    if (newPin.length === PIN_LENGTH) {
      if (step === 'atual') {
        const isValid = await verifyPin(newPin);
        if (isValid) {
          // Se o objetivo for apenas remover o PIN:
          if (isRemoving) {
            await removePin();
            await setLockEnabled(false);
            router.back();
            return;
          }

          // Se for trocar, avança para a definição do novo PIN
          setOldPin(newPin);
          setStep('definir');
          setPin('');
        } else {
          setError(true);
          setErrorMessage('PIN atual incorreto');
          setTimeout(() => {
            setPin('');
            setError(false);
            setErrorMessage('');
          }, 800);
        }
        return;
      }

      if (step === 'definir') {
        setFirstPin(newPin);
        setStep('confirmar');
        setPin('');
        return;
      }

      // step === 'confirmar'
      if (newPin === firstPin) {
        if (isChanging) {
          await changePin(oldPin, newPin);
        } else {
          await savePin(newPin);
          await setLockEnabled(true);
        }
        router.back();
      } else {
        setError(true);
        setErrorMessage('Os PINs não coincidem');
        setTimeout(() => {
          setPin('');
          setFirstPin('');
          setStep('definir');
          setError(false);
          setErrorMessage('');
        }, 800);
      }
    }
  }

  function handleDelete() {
    if (error) return;
    setPin((prev) => prev.slice(0, -1));
  }

  function getTitle() {
    if (error) return errorMessage;
    if (step === 'atual') return isRemoving ? 'Introduza o PIN para remover' : 'Introduza o PIN atual';
    if (step === 'definir') return isChanging ? 'Escolha o novo PIN' : 'Escolha um PIN de 4 dígitos';
    return 'Confirme o novo PIN';
  }

  function getSubtitle() {
    if (step === 'atual') {
      return isRemoving
        ? 'Confirme o seu código atual para desativar a segurança por PIN.'
        : 'Introduza o seu código atual para autorizar a alteração.';
    }
    if (step === 'definir') return 'Crie um código de 4 dígitos para proteger a sua app.';
    return 'Introduza novamente o mesmo PIN para confirmar.';
  }

  return (
    <View style={styles.container}>
      {/* Header com Safe Area Inset */}
      <View style={[styles.header, { paddingTop: Math.max(insets.top, 16) + 4 }]}>
        <Pressable
          style={({ pressed }) => [styles.backBtn, pressed && styles.btnPressed]}
          onPress={() => router.back()}
          hitSlop={12}
        >
          <ArrowLeft size={22} color={theme.colors.onBackground} />
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom, 16) + 20 },
        ]}
        bounces={false}
        showsVerticalScrollIndicator={false}
      >
        {/* 1. Header Visual (Ícone de Cadeado + Título) */}
        <View style={styles.titleGroup}>
          <View style={[styles.lockCircle, error && styles.lockCircleError]}>
            <Lock
              size={32}
              color={error ? theme.colors.error : theme.colors.primaryFixedDim}
            />
          </View>
          <Text style={[styles.title, error && styles.titleError]}>
            {getTitle()}
          </Text>
          <Text style={styles.subtitle}>{getSubtitle()}</Text>
        </View>

        {/* 2. Indicadores do PIN (Dots) */}
        <View style={styles.dotsRow}>
          {Array.from({ length: PIN_LENGTH }).map((_, i) => (
            <View
              key={i}
              style={[
                styles.dot,
                i < pin.length && styles.dotFilled,
                error && styles.dotError,
              ]}
            />
          ))}
        </View>

        {/* 3. Atalho Visual de Biometria (Informativo) */}
        <View style={styles.biometricHint}>
          <Fingerprint size={20} color={theme.colors.primaryFixedDim} />
          <Text style={styles.biometricText}>Suporta Impressão Digital</Text>
        </View>

        {/* 4. Keypad Numérico Arredondado */}
        <View style={styles.keypad}>
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
            <Pressable
              key={digit}
              style={({ pressed }) => [styles.keyBtn, pressed && styles.keyBtnPressed]}
              onPress={() => handleDigit(digit)}
            >
              <Text style={styles.keyText}>{digit}</Text>
            </Pressable>
          ))}

          {/* Célula Vazia para Alinhamento Grid */}
          <View style={styles.keyBtnEmpty} />

          {/* Tecla 0 */}
          <Pressable
            style={({ pressed }) => [styles.keyBtn, pressed && styles.keyBtnPressed]}
            onPress={() => handleDigit('0')}
          >
            <Text style={styles.keyText}>0</Text>
          </Pressable>

          {/* Tecla Backspace */}
          <Pressable
            style={({ pressed }) => [styles.keyBtnEmpty, pressed && styles.btnPressed]}
            onPress={handleDelete}
          >
            <X size={24} color={theme.colors.onBackground} />
          </Pressable>
        </View>

        {/* 5. Ação de Recomeçar */}
        {step === 'confirmar' && (
          <Pressable
            style={({ pressed }) => [styles.resetBtn, pressed && styles.btnPressed]}
            onPress={() => {
              setStep('definir');
              setPin('');
              setFirstPin('');
              setError(false);
              setErrorMessage('');
            }}
          >
            <Text style={styles.resetBtnText}>Recomeçar Definição</Text>
          </Pressable>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  header: {
    paddingHorizontal: theme.spacing.marginMobile,
    paddingBottom: theme.spacing.stackSm,
    backgroundColor: theme.colors.background,
    zIndex: 10,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: theme.rounded.full,
    backgroundColor: theme.colors.surfaceContainerLow,
    justifyContent: 'center',
    alignItems: 'center',
  },
  scrollContent: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: theme.spacing.marginMobile,
    paddingTop: theme.spacing.stackMd,
  },
  titleGroup: {
    alignItems: 'center',
    marginBottom: theme.spacing.stackLg,
  },
  lockCircle: {
    width: 64,
    height: 64,
    borderRadius: theme.rounded.full,
    backgroundColor: theme.colors.surfaceContainerLow,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: theme.spacing.stackMd,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
  },
  lockCircleError: {
    backgroundColor: theme.colors.errorContainer,
    borderColor: theme.colors.error,
  },
  title: {
    ...theme.typography.headlineLg,
    color: theme.colors.onBackground,
    fontSize: 20,
    fontWeight: '700',
    textAlign: 'center',
  },
  titleError: {
    color: theme.colors.error,
  },
  subtitle: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
    fontSize: 13,
    textAlign: 'center',
    marginTop: 4,
    paddingHorizontal: 20,
  },
  dotsRow: {
    flexDirection: 'row',
    gap: 16,
    marginVertical: theme.spacing.stackMd,
  },
  dot: {
    width: 16,
    height: 16,
    borderRadius: theme.rounded.full,
    borderWidth: 2,
    borderColor: theme.colors.outline,
    backgroundColor: 'transparent',
  },
  dotFilled: {
    backgroundColor: theme.colors.primaryFixedDim,
    borderColor: theme.colors.primaryFixedDim,
  },
  dotError: {
    backgroundColor: theme.colors.error,
    borderColor: theme.colors.error,
  },
  biometricHint: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: theme.spacing.stackLg,
  },
  biometricText: {
    ...theme.typography.labelBold,
    color: theme.colors.primaryFixedDim,
    fontSize: 13,
  },
  keypad: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    width: 280,
    justifyContent: 'space-between',
    gap: 18,
  },
  keyBtn: {
    width: 72,
    height: 72,
    borderRadius: theme.rounded.full,
    backgroundColor: theme.colors.surfaceContainerLow,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
  },
  keyBtnPressed: {
    backgroundColor: theme.colors.surfaceContainerHigh,
    opacity: 0.8,
  },
  keyBtnEmpty: {
    width: 72,
    height: 72,
    justifyContent: 'center',
    alignItems: 'center',
  },
  keyText: {
    ...theme.typography.headlineLg,
    color: theme.colors.onBackground,
    fontSize: 24,
    fontWeight: '700',
  },
  resetBtn: {
    marginTop: theme.spacing.stackMd,
    paddingVertical: 10,
    paddingHorizontal: 16,
  },
  resetBtnText: {
    ...theme.typography.labelBold,
    color: theme.colors.primaryFixedDim,
    fontSize: 14,
  },
  btnPressed: {
    opacity: 0.7,
  },
});