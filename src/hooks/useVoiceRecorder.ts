import { AudioModule, createAudioPlayer, RecordingPresets, useAudioRecorder } from 'expo-audio';
import { useState } from 'react';
import {
  ParsedVoiceResult,
  parseVoiceIntent,
  transcribeAudioWithGroq,
} from '../services/voice-processing.service';

export function useVoiceRecorder() {
  const audioRecorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [isRecordingState, setIsRecordingState] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [lastUri, setLastUri] = useState<string | null>(null);

  async function startRecording() {
    try {
      const status = await AudioModule.requestRecordingPermissionsAsync();
      if (!status.granted) {
        console.warn('Permissão de microfone negada');
        return;
      }

      // Configura o modo de áudio para gravação
      await AudioModule.setAudioModeAsync({
        allowsRecording: true,
        // playsInSilentModeIOS: true,
      });

      if (audioRecorder.isRecording) {
        await audioRecorder.stop();
      }

      setLastUri(null);
      await audioRecorder.prepareToRecordAsync();
      audioRecorder.record();
      setIsRecordingState(true);
    } catch (err) {
      console.error('Falha ao iniciar gravação', err);
      setIsRecordingState(false);
    }
  }

  async function stopRecording(): Promise<string | null> {
    try {
      if (audioRecorder.isRecording || isRecordingState) {
        await audioRecorder.stop();
      }
      setIsRecordingState(false);

      const uri = audioRecorder.uri;
      if (uri) {
        setLastUri(uri);
        return uri;
      }
    } catch (error) {
      console.error('Erro ao parar gravação:', error);
    } finally {
      setIsRecordingState(false);
    }
    return null;
  }

  // Descarta o áudio gravado se não gostar
  function discardRecording() {
    setLastUri(null);
    setIsPlaying(false);
  }

  // Toca o áudio garantindo que o modo de áudio reproduz no altifalante
  async function playLastRecording() {
    if (!lastUri) return;
    try {
      // Garante modo de reprodução normal (altifalante)
      await AudioModule.setAudioModeAsync({
        allowsRecording: false,
        // playsInSilentModeIOS: true,
      });

      setIsPlaying(true);
      const player = createAudioPlayer(lastUri);
      
      player.addListener('playbackStatusUpdate', (status) => {
        if (status.didJustFinish) {
          setIsPlaying(false);
        }
      });

      player.play();
    } catch (err) {
      console.error('Erro ao reproduzir áudio:', err);
      setIsPlaying(false);
    }
  }

  async function sendToGroq(uriToSend?: string): Promise<ParsedVoiceResult | null> {
    const targetUri = uriToSend || lastUri;
    if (!targetUri) return null;

    setIsProcessing(true);
    try {
      const rawText = await transcribeAudioWithGroq(targetUri);
      console.log('Transcrição Groq:', rawText);
      const parsed = parseVoiceIntent(rawText);
      return parsed;
    } catch (error) {
      console.error('Erro no processamento de voz:', error);
      return null;
    } finally {
      setIsProcessing(false);
      setLastUri(null);
    }
  }

  return {
    isRecording: isRecordingState || audioRecorder.isRecording,
    isProcessing,
    isPlaying,
    lastUri,
    startRecording,
    stopRecording,
    discardRecording,
    playLastRecording,
    sendToGroq,
  };
}