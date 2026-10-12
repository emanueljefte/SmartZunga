import { theme } from '@/src/constants/theme';
import { useVoiceRecorder } from '@/src/hooks/useVoiceRecorder';
import { ParsedVoiceResult } from '@/src/services/voice-processing.service';
import { Mic, MicOff } from 'lucide-react-native';
import { ActivityIndicator, Pressable, StyleSheet } from 'react-native';

type Props = {
  onResult: (result: ParsedVoiceResult) => void;
  size?: number;
};

export function VoiceInputButton({ onResult, size = 44 }: Props) {
  const { isRecording, isProcessing, startRecording, stopRecording } = useVoiceRecorder();

  async function handleToggle() {
    
    if (isRecording) {
      const result = await stopRecording();
      if (result) {
        onResult(result);
      }
    } else {
      await startRecording();
    }
  }

  return (
    <Pressable
      style={[
        styles.btn,
        { width: size, height: size, borderRadius: size / 2 },
        isRecording && styles.btnActive,
      ]}
      onPress={handleToggle}
      disabled={isProcessing}
    >
      {isProcessing ? (
        <ActivityIndicator color={theme.colors.onPrimary} size="small" />
      ) : isRecording ? (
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
  btnActive: {
    backgroundColor: theme.colors.error,
    borderColor: theme.colors.error,
  },
});