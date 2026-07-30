import { COLORS } from '@/src/constants/colors';
import { authenticateWithBiometrics, isBiometricAvailable, verifyPin } from '@/src/services/security.service';
import { router } from 'expo-router';
import { Delete, Fingerprint } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

const PIN_LENGTH = 4;

export default function Lock() {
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

  function handleDelete() {
    setPin((prev) => prev.slice(0, -1));
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Entra com o teu PIN</Text>

      <View style={styles.dotsRow}>
        {Array.from({ length: PIN_LENGTH }).map((_, i) => (
          <View
            key={i}
            style={[styles.dot, i < pin.length && styles.dotFilled, error && styles.dotError]}
          />
        ))}
      </View>

      {biometricAvailable && (
        <Pressable style={styles.biometricBtn} onPress={tryBiometric}>
          <Fingerprint color={COLORS.primary} size={22} />
          <Text style={styles.biometricText}>Usar impressão digital</Text>
        </Pressable>
      )}

      <View style={styles.keypad}>
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
          <Pressable key={d} style={styles.key} onPress={() => handleDigit(d)}>
            <Text style={styles.keyText}>{d}</Text>
          </Pressable>
        ))}
        <View style={styles.key} />
        <Pressable style={styles.key} onPress={() => handleDigit('0')}>
          <Text style={styles.keyText}>0</Text>
        </Pressable>
        <Pressable style={styles.key} onPress={handleDelete}>
          <Delete color={COLORS.textMuted} size={22} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background, alignItems: 'center', justifyContent: 'center', gap: 24 },
  title: { color: '#FFFFFF', fontSize: 18, fontWeight: '600' },
  dotsRow: { flexDirection: 'row', gap: 16 },
  dot: { width: 16, height: 16, borderRadius: 8, borderWidth: 2, borderColor: COLORS.surfaceAlt },
  dotFilled: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  dotError: { backgroundColor: COLORS.danger, borderColor: COLORS.danger },
  biometricBtn: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  biometricText: { color: COLORS.primary, fontSize: 14, fontWeight: '600' },
  keypad: { flexDirection: 'row', flexWrap: 'wrap', width: 260, justifyContent: 'space-between', rowGap: 16 },
  key: { width: 76, height: 76, borderRadius: 38, backgroundColor: COLORS.surface, alignItems: 'center', justifyContent: 'center' },
  keyText: { color: '#FFFFFF', fontSize: 24, fontWeight: '600' },
});