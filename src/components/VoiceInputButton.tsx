import { CenteredModal } from '@/src/components/CenteredModal';
import { theme } from '@/src/constants/theme';
import { VOICE_TIPS, type VoiceContext } from '@/src/constants/voice-tips';
import { useVoiceRecorder } from '@/src/hooks/useVoiceRecorder';
import { ParsedVoiceResult } from '@/src/services/voice-processing.service';
import { AudioModule } from 'expo-audio';
import { HelpCircle, Mic } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, PanResponder, Pressable, StyleSheet, Text, View } from 'react-native';

type Props = {
  onResult: (result: ParsedVoiceResult) => void;
  size?: number;
  /** Ecrã onde o botão está: define o lembrete de como falar. */
  context?: VoiceContext;
};

/** Abaixo disto (ms) considera-se um toque e não se envia nada. */
const MIN_HOLD_MS = 600;
/** Quanto se desliza para a esquerda (px) para cancelar. */
const CANCEL_DX = -70;

/**
 * Mantém premido para gravar, solta para enviar (como no WhatsApp).
 * Desliza para a esquerda antes de soltar para cancelar.
 */
export function VoiceInputButton({ onResult, size = 44, context }: Props) {
  const [tipOpen, setTipOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [shortHint, setShortHint] = useState(false);
  const [permHint, setPermHint] = useState(false);
  /** O Android mostra a janela do microfone na 1ª vez; essa janela roubava o toque. */
  const micOk = useRef(false);
  const tip = context ? VOICE_TIPS[context] : null;

  const { isRecording, isProcessing, startRecording, stopRecording, discardRecording, sendToGroq } =
    useVoiceRecorder();

  // O PanResponder guarda funções antigas: usamos sempre a versão mais recente.
  const api = useRef({ startRecording, stopRecording, discardRecording, sendToGroq, onResult, isProcessing });
  api.current = { startRecording, stopRecording, discardRecording, sendToGroq, onResult, isProcessing };

  const startedAt = useRef(0);
  const startPromise = useRef<Promise<void> | null>(null);
  const willCancel = useRef(false);
  const active = useRef(false);

  useEffect(() => {
    AudioModule.getRecordingPermissionsAsync()
      .then((st) => {
        micOk.current = !!st.granted;
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!permHint) return;
    const t = setTimeout(() => setPermHint(false), 3000);
    return () => clearTimeout(t);
  }, [permHint]);

  useEffect(() => {
    if (!shortHint) return;
    const t = setTimeout(() => setShortHint(false), 1800);
    return () => clearTimeout(t);
  }, [shortHint]);

  async function finish() {
    if (!active.current) return;
    active.current = false;
    const held = Date.now() - startedAt.current;
    const cancelled = willCancel.current;
    willCancel.current = false;
    setCancelling(false);

    // Garante que a gravação já arrancou antes de a parar.
    await startPromise.current;
    const uri = await api.current.stopRecording();

    if (!uri || cancelled) {
      api.current.discardRecording();
      return;
    }
    if (held < MIN_HOLD_MS) {
      api.current.discardRecording();
      setShortHint(true);
      return;
    }
    const result = await api.current.sendToGroq(uri);
    if (result) api.current.onResult(result);
  }

  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => !api.current.isProcessing,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        if (!micOk.current) {
          // Sem permissão: pede-a agora (sem gravar) e pede para tentar outra vez.
          active.current = false;
          AudioModule.requestRecordingPermissionsAsync()
            .then((st) => {
              micOk.current = !!st.granted;
              if (st.granted) setPermHint(true);
            })
            .catch(() => {});
          return;
        }
        active.current = true;
        willCancel.current = false;
        startedAt.current = Date.now();
        setShortHint(false);
        startPromise.current = api.current.startRecording();
      },
      onPanResponderMove: (_e, g) => {
        const cancel = g.dx < CANCEL_DX;
        if (cancel !== willCancel.current) {
          willCancel.current = cancel;
          setCancelling(cancel);
        }
      },
      onPanResponderRelease: () => {
        finish();
      },
      onPanResponderTerminate: () => {
        willCancel.current = true;
        finish();
      },
    }),
  ).current;

  return (
    <View style={styles.container}>
      {/* Estado ao gravar / aviso de toque curto */}
      {isRecording && (
        <Text style={[styles.status, cancelling && styles.statusCancel]}>
          {cancelling ? 'Solta para cancelar' : '‹ A gravar… desliza para cancelar'}
        </Text>
      )}
      {!isRecording && permHint && <Text style={styles.status}>Microfone ativado. Mantém premido para falar</Text>}
      {!isRecording && !permHint && shortHint && <Text style={styles.status}>Mantém premido para falar</Text>}

      {/* Ajuda: explica como falar */}
      {tip && !isRecording && !isProcessing && (
        <Pressable onPress={() => setTipOpen(true)} hitSlop={8}>
          <HelpCircle color={theme.colors.onSurfaceVariant} size={size * 0.4} />
        </Pressable>
      )}

      <View
        {...pan.panHandlers}
        style={[
          styles.btn,
          { width: size, height: size, borderRadius: size / 2 },
          isRecording && styles.btnActive,
          isRecording && cancelling && styles.btnCancel,
          isRecording && { transform: [{ scale: 1.15 }] },
        ]}
      >
        {isProcessing ? (
          <ActivityIndicator color={theme.colors.primary} size="small" />
        ) : (
          <Mic color={isRecording ? theme.colors.onPrimary : theme.colors.primary} size={size * 0.45} />
        )}
      </View>

      {tip && (
        <CenteredModal visible={tipOpen} onClose={() => setTipOpen(false)}>
          <View style={styles.tipBody}>
            <Text style={styles.tipTitle}>{tip.title}</Text>
            <Text style={styles.tipHow}>
              Mantém premido o microfone enquanto falas e solta para enviar. Desliza para a esquerda para cancelar.
            </Text>
            <Text style={styles.tipText}>{tip.intro}</Text>
            <Text style={styles.tipLabel}>Exemplos</Text>
            {tip.examples.map((e) => (
              <Text key={e} style={styles.tipExample}>{e}</Text>
            ))}
            <Text style={styles.tipText}>{tip.avoid}</Text>
            <Pressable style={styles.tipPrimary} onPress={() => setTipOpen(false)}>
              <Text style={styles.tipPrimaryText}>Entendi</Text>
            </Pressable>
          </View>
        </CenteredModal>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  status: { fontSize: 12, color: theme.colors.onSurfaceVariant, fontWeight: '600' },
  statusCancel: { color: theme.colors.error },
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
  btnCancel: {
    backgroundColor: theme.colors.outline,
    borderColor: theme.colors.outline,
  },
  tipBody: { padding: 20, gap: 8 },
  tipTitle: { fontSize: 18, fontWeight: '800', color: theme.colors.onSurface },
  tipHow: { fontSize: 14, fontWeight: '600', color: theme.colors.onSurface },
  tipText: { fontSize: 14, color: theme.colors.onSurfaceVariant },
  tipLabel: { fontSize: 12, fontWeight: '700', color: theme.colors.onSurface, marginTop: 4 },
  tipExample: { fontSize: 14, color: theme.colors.primary, fontWeight: '600' },
  tipPrimary: {
    marginTop: 10,
    backgroundColor: theme.colors.primary,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  tipPrimaryText: { color: theme.colors.onPrimary, fontWeight: '700' },
});
