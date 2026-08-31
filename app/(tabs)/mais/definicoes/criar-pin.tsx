import { theme } from '@/src/constants/theme';
import { router, useLocalSearchParams } from 'expo-router';
import {
  ArrowLeft,
  Fingerprint,
  Lock,
  X
} from 'lucide-react-native';
import { useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View
} from 'react-native';

import { changePin, savePin, setLockEnabled, verifyPin } from '@/src/services/security.service';

const PIN_LENGTH = 4;

export default function CriarPin() {
  const { mode } = useLocalSearchParams<{ mode?: 'trocar' | 'trocar-esquecido' }>();
  const isChanging = mode === 'trocar';
  const isForgotFlow = mode === 'trocar-esquecido';
  const [step, setStep] = useState<'atual' | 'definir' | 'confirmar'>(isChanging ? 'atual' : 'definir');
  const [oldPin, setOldPin] = useState('');
  const [firstPin, setFirstPin] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState(false);

  async function handleDigit(digit: string) {
    if (pin.length >= PIN_LENGTH) return;
    const newPin = pin + digit;
    setPin(newPin);

    if (newPin.length === PIN_LENGTH) {
      if (step === 'atual') {
        const isValid = await verifyPin(newPin);
        if (isValid) {
          setOldPin(newPin);
          setStep('definir');
          setPin('');
        } else {
          setError(true);
          setTimeout(() => { setPin(''); setError(false); }, 600);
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
        setTimeout(() => {
          setPin('');
          setFirstPin('');
          setStep(isChanging ? 'definir' : 'definir'); // volta a "definir", não pede o PIN atual outra vez
          setError(false);
        }, 600);
      }
    }
  }


  function handleDelete() {
    if (error) return;
    setPin((prev) => prev.slice(0, -1));
  }

  const titleByStep = {
    atual: 'Introduz o PIN atual',
    definir: isChanging ? 'Escolhe o novo PIN' : 'Escolhe um PIN de 4 dígitos',
    confirmar: 'Repete o PIN',
  };
  return (
    <View style={styles.container}>
      {/* Header com Botão Voltar */}
      <View style={styles.header}>
        <Pressable style={styles.backBtn} onPress={() => router.back()} hitSlop={12}>
          <ArrowLeft size={22} color={theme.colors.onBackground} />
        </Pressable>
      </View>

      <View style={styles.content}>
        {/* 1. Header Visual (Ícone de Cadeado + Título) */}
        <View style={styles.titleGroup}>
          <View style={[styles.lockCircle, error && styles.lockCircleError]}>
            <Lock
              size={32}
              color={error ? theme.colors.error : theme.colors.primaryFixedDim}
            />
          </View>
          <Text style={styles.title}>
            {error
              ? 'PINs não coincidem'
              : titleByStep[step]}
          </Text>
          <Text style={styles.subtitle}>
            {step === 'definir'
              ? 'Crie um código de 4 dígitos para proteger a sua app.'
              : 'Introduza novamente o mesmo PIN para confirmar.'}
          </Text>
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
          <Fingerprint size={24} color={theme.colors.primaryFixedDim} />
          <Text style={styles.biometricText}>Suporta Impressão Digital</Text>
        </View>

        {/* 4. Keypad Numérico Arredondado */}
        <View style={styles.keypad}>
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
            <Pressable
              key={digit}
              style={styles.keyBtn}
              onPress={() => handleDigit(digit)}
            >
              <Text style={styles.keyText}>{digit}</Text>
            </Pressable>
          ))}

          {/* Célula Vazia para Alinhamento Grid */}
          <View style={styles.keyBtnEmpty} />

          {/* Tecla 0 */}
          <Pressable style={styles.keyBtn} onPress={() => handleDigit('0')}>
            <Text style={styles.keyText}>0</Text>
          </Pressable>

          {/* Tecla Backspace */}
          <Pressable style={styles.keyBtnEmpty} onPress={handleDelete}>
            <X size={24} color={theme.colors.onBackground} />
          </Pressable>
        </View>

        {/* 5. Ação do Rodapé */}
        {step === 'confirmar' && (
          <Pressable
            style={styles.resetBtn}
            onPress={() => {
              setStep('definir');
              setPin('');
              setFirstPin('');
              setError(false);
            }}
          >
            <Text style={styles.resetBtnText}>Recomeçar Definição</Text>
          </Pressable>
        )}
      </View>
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
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: theme.spacing.marginMobile,
    paddingBottom: 40,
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
    fontSize: 22,
    fontWeight: '700',
    textAlign: 'center',
  },
  subtitle: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
    fontSize: 14,
    textAlign: 'center',
    marginTop: 4,
  },
  dotsRow: {
    flexDirection: 'row',
    gap: 16,
    marginVertical: theme.spacing.stackLg,
  },
  dot: {
    width: 18,
    height: 18,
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
    marginBottom: theme.spacing.stackLg * 1.5,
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
    gap: 20,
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
  keyBtnEmpty: {
    width: 72,
    height: 72,
    justifyContent: 'center',
    alignItems: 'center',
  },
  keyText: {
    ...theme.typography.headlineLg,
    color: theme.colors.onBackground,
    fontSize: 26,
    fontWeight: '700',
  },
  resetBtn: {
    marginTop: theme.spacing.stackLg,
    paddingVertical: 10,
    paddingHorizontal: 16,
  },
  resetBtnText: {
    ...theme.typography.labelBold,
    color: theme.colors.primaryFixedDim,
    fontSize: 14,
  },
});