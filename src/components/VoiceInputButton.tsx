import { theme } from '@/src/constants/theme';
import { useVoiceRecorder } from '@/src/hooks/useVoiceRecorder';
import { ParsedVoiceResult } from '@/src/services/voice-processing.service';
import { Mic, Play, Send, Square, X } from 'lucide-react-native';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

type Props = {
  onResult: (result: ParsedVoiceResult) => void;
  size?: number;
};

export function VoiceInputButton({ onResult, size = 44 }: Props) {
  const {
    isRecording,
    isProcessing,
    isPlaying,
    lastUri,
    startRecording,
    stopRecording,
    discardRecording,
    playLastRecording,
    sendToGroq,
  } = useVoiceRecorder();

  async function handlePress() {
    if (isRecording) {
      await stopRecording();
    } else if (lastUri) {
      const result = await sendToGroq(lastUri);
      if (result) {
        onResult(result);
      }
    } else {
      await startRecording();
    }
  }

  return (
    <View style={styles.container}>
      {/* Botão de Descartar (Aparece se gravou mas não quer enviar) */}
      {lastUri && !isRecording && !isProcessing && (
        <Pressable
          style={[styles.secondaryBtn, { width: size * 0.75, height: size * 0.75, borderRadius: size * 0.375 }]}
          onPress={discardRecording}
        >
          <X color={theme.colors.error} size={size * 0.35} />
        </Pressable>
      )}

      {/* Botão de Ouvir / Play */}
      {lastUri && !isRecording && !isProcessing && (
        <Pressable
          style={[
            styles.secondaryBtn,
            { width: size * 0.75, height: size * 0.75, borderRadius: size * 0.375 },
            isPlaying && styles.secondaryBtnActive,
          ]}
          onPress={playLastRecording}
        >
          <Play color={isPlaying ? theme.colors.error : theme.colors.primary} size={size * 0.35} />
        </Pressable>
      )}

      {/* Botão Principal Dinâmico (Mic -> Stop -> Send) */}
      <Pressable
        style={[
          styles.btn,
          { width: size, height: size, borderRadius: size / 2 },
          isRecording && styles.btnActive,
          lastUri && !isRecording && styles.btnReady,
        ]}
        onPress={handlePress}
        disabled={isProcessing}
      >
        {isProcessing ? (
          <ActivityIndicator color={theme.colors.onPrimary} size="small" />
        ) : isRecording ? (
          <Square color={theme.colors.onPrimary} size={size * 0.4} />
        ) : lastUri ? (
          <Send color={theme.colors.onPrimary} size={size * 0.4} />
        ) : (
          <Mic color={theme.colors.primary} size={size * 0.45} />
        )}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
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
  btnReady: {
    backgroundColor: theme.colors.primary,
    borderColor: theme.colors.primary,
  },
  secondaryBtn: {
    backgroundColor: theme.colors.surfaceContainerHigh,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: theme.colors.primary,
  },
  secondaryBtnActive: {
    borderColor: theme.colors.error,
  },
});