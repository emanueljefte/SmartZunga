import { COLORS } from '@/src/constants/colors';
import Voice from '@react-native-voice/voice';
import { Mic, MicOff } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet } from 'react-native';

type Props = {
  onResult: (text: string) => void;
  size?: number;
};

// Toque simples liga/desliga (não press-and-hold) — segurar botão exige
// coordenação motora fina que atrapalha em movimento/pressa de venda.
export function VoiceInputButton({ onResult, size = 44 }: Props) {
  const [listening, setListening] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    Voice.onSpeechResults = (e) => {
      const text = e.value?.[0];
      if (text) onResult(text);
      setListening(false);
    };
    Voice.onSpeechError = () => {
      setError(true);
      setListening(false);
      setTimeout(() => setError(false), 2000);
    };

    return () => {
      Voice.destroy().then(Voice.removeAllListeners);
    };
  }, []);

  async function toggleListening() {
    if (listening) {
      await Voice.stop();
      setListening(false);
      return;
    }
    try {
      await Voice.start('pt-PT'); // pt-AO raramente disponível nos packs do telemóvel
      setListening(true);
    } catch {
      setError(true);
      setTimeout(() => setError(false), 2000);
    }
  }

  return (
    <Pressable
      style={[
        styles.btn,
        { width: size, height: size, borderRadius: size / 2 },
        listening && styles.btnActive,
        error && styles.btnError,
      ]}
      onPress={toggleListening}
    >
      {listening ? (
        <ActivityIndicator color="#FFFFFF" size="small" />
      ) : error ? (
        <MicOff color="#FFFFFF" size={size * 0.45} />
      ) : (
        <Mic color={COLORS.primary} size={size * 0.45} />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: {
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: COLORS.primary,
  },
  btnActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  btnError: { backgroundColor: COLORS.danger, borderColor: COLORS.danger },
});