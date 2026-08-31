import { theme } from '@/src/constants/theme';
import { requestSpeechPermission, startListening, stopListening } from '@/src/services/speech.service';
import { useSpeechRecognitionEvent } from 'expo-speech-recognition';
import { Mic, MicOff } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet } from 'react-native';

type Props = {
  onResult: (text: string) => void;
  size?: number;
};

export function VoiceInputButton({ onResult, size = 44 }: Props) {
  const [listening, setListening] = useState(false);
  const [error, setError] = useState(false);

  useSpeechRecognitionEvent('result', (event) => {
    const text = event.results[0]?.transcript;
    if (text) onResult(text);
    setListening(false);
  });

  useSpeechRecognitionEvent('error', () => {
    setError(true);
    setListening(false);
    setTimeout(() => setError(false), 2000);
  });

  useSpeechRecognitionEvent('end', () => setListening(false));

  async function toggleListening() {
    if (listening) {
      stopListening();
      setListening(false);
      return;
    }

    const granted = await requestSpeechPermission();
    if (!granted) {
      setError(true);
      setTimeout(() => setError(false), 2000);
      return;
    }

    startListening();
    setListening(true);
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
        <ActivityIndicator color={theme.colors.onPrimary} size="small" />
      ) : error ? (
        <MicOff color={theme.colors.onPrimary} size={size * 0.45} />
      ) : (
        <Mic color={theme.colors.primary} size={size * 0.45} />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: {
    backgroundColor: theme.colors.surfaceContainerLow,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: theme.colors.primary,
  },
  btnActive: { backgroundColor: theme.colors.primary, borderColor: theme.colors.primary },
  btnError: { backgroundColor: theme.colors.error, borderColor: theme.colors.error },
});