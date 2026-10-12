import { theme } from '@/src/constants/theme';
import { getAuthState } from '@/src/services/auth.service';
import { authenticateWithBiometrics, isBiometricAvailable, removePin, verifyPin } from '@/src/services/security.service';
import { router } from 'expo-router';
import { Delete, Fingerprint, Lock } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import {
  Alert, Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  View
} from 'react-native';

const PIN_LENGTH = 4;

export default function LockScreen() {
  const [pin, setPin] = useState('');
  const [error, setError] = useState(false);
  const [biometricAvailable, setBiometricAvailable] = useState(false);

  useEffect(() => {
    isBiometricAvailable().then((available) => {
      setBiometricAvailable(available);
      if (available) tryBiometric();
    });
  }, []);

  async function tryBiometric() {
    const success = await authenticateWithBiometrics();
    if (success) router.replace('/(tabs)');
  }

  async function handleDigit(digit: string) {
    if (pin.length >= PIN_LENGTH) return;
    const newPin = pin + digit;
    setPin(newPin);

    if (newPin.length === PIN_LENGTH) {
      const valid = await verifyPin(newPin);
      if (valid) {
        router.replace('/(tabs)');
      } else {
        setError(true);
        setTimeout(() => {
          setPin('');
          setError(false);
        }, 600);
      }
    }
  }

  async function handleForgotPin() {
    const { hasAccount } = await getAuthState();

    if (hasAccount) {
      // Tem conta cloud: pode recuperar via login remoto, que é
      // validado no servidor — muito mais seguro que um "esqueci" local.
      Alert.alert(
        'Esqueceste o PIN?',
        'Podes entrar com a tua conta na nuvem (telefone + PIN da conta) para confirmares que és tu, e depois criar um novo PIN de desbloqueio.',
        [
          { text: 'Cancelar', style: 'cancel' },
          { text: 'Entrar com a Conta', onPress: () => router.push('/(tabs)/mais/conta/login?returnTo=reset-pin') },
        ]
      );
    } else {
      // Sem conta cloud: não há como confirmar identidade remotamente —
      // o único caminho é apagar o PIN, o que remove a proteção do
      // dispositivo. Avisa isso claramente antes de aceitar.
      Alert.alert(
        'Esqueceste o PIN?',
        'Sem conta na nuvem não é possível confirmar que és tu. Podes remover a proteção por PIN, mas isto significa que qualquer pessoa com este telemóvel poderá abrir a app sem pedir nada.',
        [
          { text: 'Cancelar', style: 'cancel' },
          {
            text: 'Remover Proteção',
            style: 'destructive',
            onPress: async () => {
              await removePin();
              router.replace('/(tabs)');
            },
          },
        ]
      );
    }
  }

  function handleDelete() {
    setPin((prev) => prev.slice(0, -1));
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.content}>
        {/* Ícone de Cadeado Verde e Título */}
        <View style={styles.header}>
          <View style={styles.iconContainer}>
            <Lock size={32} color={theme.colors.primaryFixedDim} />
          </View>
          <Text style={styles.title}>Acesso Seguro</Text>
        </View>

        {/* Indicadores do PIN (Dots) */}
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

        {/* Botão de Biometria */}
        {biometricAvailable ? (
          <Pressable style={styles.biometricBtn} onPress={tryBiometric}>
            <Fingerprint color={theme.colors.primaryFixedDim} size={48} />
            <Text style={styles.biometricText}>Usar Biometria</Text>
          </Pressable>
        ) : (
          <View style={{ height: 80 }} />
        )}

        {/* Teclado Numérico */}
        <View style={styles.keypad}>
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
            <Pressable key={d} style={styles.key} onPress={() => handleDigit(d)}>
              <Text style={styles.keyText}>{d}</Text>
            </Pressable>
          ))}

          {/* Spacer para alinhar o '0' ao centro */}
          <View style={styles.keyEmpty} />

          <Pressable style={styles.key} onPress={() => handleDigit('0')}>
            <Text style={styles.keyText}>0</Text>
          </Pressable>

          <Pressable style={styles.keyAction} onPress={handleDelete} hitSlop={10}>
            <Delete color={theme.colors.onSurfaceVariant} size={24} />
          </Pressable>
        </View>

        {/* Link Esqueci o PIN */}
        <Pressable style={styles.forgotBtn} onPress={handleForgotPin}>
          <Text style={styles.forgotBtnText}>Esqueci o PIN</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  content: {
    flex: 1,
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: theme.spacing.marginMobile,
    paddingTop: 40,
    paddingBottom: 52,
  },
  header: {
    alignItems: 'center',
    gap: 16,
  },
  iconContainer: {
    width: 64,
    height: 64,
    borderRadius: theme.rounded.full,
    backgroundColor: theme.colors.surfaceContainerLow,
    justifyContent: 'center',
    alignItems: 'center',
  },
  title: {
    ...theme.typography.headlineLg,
    color: theme.colors.onBackground,
    fontSize: 24,
    fontWeight: '700',
  },
  dotsRow: {
    flexDirection: 'row',
    gap: 16,
  },
  dot: {
    width: 14,
    height: 14,
    borderRadius: theme.rounded.full,
    borderWidth: 2,
    borderColor: theme.colors.outlineVariant,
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
  biometricBtn: {
    alignItems: 'center',
    gap: 8,
  },
  biometricText: {
    ...theme.typography.labelBold,
    color: theme.colors.onBackground,
    fontSize: 14,
  },
  keypad: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    width: '100%',
    maxWidth: 320,
    rowGap: 16,
    columnGap: 24,
  },
  key: {
    width: 72,
    height: 72,
    borderRadius: theme.rounded.full,
    backgroundColor: theme.colors.surfaceContainerLowest,
    justifyContent: 'center',
    alignItems: 'center',
  },
  keyEmpty: {
    width: 72,
    height: 72,
  },
  keyAction: {
    width: 72,
    height: 72,
    justifyContent: 'center',
    alignItems: 'center',
  },
  keyText: {
    ...theme.typography.headlineLg,
    color: theme.colors.onBackground,
    fontSize: 24,
    fontWeight: '600',
  },
  forgotBtn: { marginTop: 24, paddingVertical: 10 },
  forgotBtnText: { color: theme.colors.onSurfaceVariant, fontSize: 13, textAlign: 'center' },
  forgotText: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
    fontSize: 14,
  },
});