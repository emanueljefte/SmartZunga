import { ScreenHeader } from '@/src/components/ScreenHeader';
import { COLORS } from '@/src/constants/colors';
import { savePin, setLockEnabled } from '@/src/services/security.service';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

const PIN_LENGTH = 4;

// Fluxo em 2 passos dentro do mesmo ecrã: define, depois confirma repetindo —
// evita PIN errado por ela ter tocado errado sem perceber.
export default function CriarPin() {
  const [step, setStep] = useState<'definir' | 'confirmar'>('definir');
  const [firstPin, setFirstPin] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState(false);

  async function handleDigit(digit: string) {
    if (pin.length >= PIN_LENGTH) return;
    const newPin = pin + digit;
    setPin(newPin);

    if (newPin.length === PIN_LENGTH) {
      if (step === 'definir') {
        setFirstPin(newPin);
        setStep('confirmar');
        setPin('');
      } else {
        if (newPin === firstPin) {
          await savePin(newPin);
          await setLockEnabled(true);
          router.back();
        } else {
          setError(true);
          setTimeout(() => {
            setPin('');
            setFirstPin('');
            setStep('definir');
            setError(false);
          }, 600);
        }
      }
    }
  }

  return (
    <View style={styles.container}>
      <ScreenHeader title="Criar PIN" />
      <View style={styles.content}>
        <Text style={styles.title}>
          {step === 'definir' ? 'Escolhe um PIN de 4 dígitos' : 'Repete o PIN'}
        </Text>

        <View style={styles.dotsRow}>
          {Array.from({ length: PIN_LENGTH }).map((_, i) => (
            <View key={i} style={[styles.dot, i < pin.length && styles.dotFilled, error && styles.dotError]} />
          ))}
        </View>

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
          <Pressable style={styles.key} onPress={() => setPin((p) => p.slice(0, -1))}>
            <Text style={styles.keyText}>⌫</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  content: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 24 },
  title: { color: '#FFFFFF', fontSize: 16, fontWeight: '600' },
  dotsRow: { flexDirection: 'row', gap: 16 },
  dot: { width: 16, height: 16, borderRadius: 8, borderWidth: 2, borderColor: COLORS.surfaceAlt },
  dotFilled: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  dotError: { backgroundColor: COLORS.danger, borderColor: COLORS.danger },
  keypad: { flexDirection: 'row', flexWrap: 'wrap', width: 260, justifyContent: 'space-between', rowGap: 16 },
  key: { width: 76, height: 76, borderRadius: 38, backgroundColor: COLORS.surface, alignItems: 'center', justifyContent: 'center' },
  keyText: { color: '#FFFFFF', fontSize: 24, fontWeight: '600' },
});