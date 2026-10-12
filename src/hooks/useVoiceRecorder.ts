import { AudioModule, RecordingPresets, useAudioRecorder } from 'expo-audio';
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
  const [result, setResult] = useState<ParsedVoiceResult | null>(null);

  async function startRecording() {
    try {
      // 1. Pedir permissões do microfone
      const status = await AudioModule.requestRecordingPermissionsAsync();
      if (!status.granted) {
        console.warn('Permissão de microfone negada');
        return;
      }

      // 2. Preparar a gravação (garante a inicialização da sessão de áudio)
      if (typeof audioRecorder.prepareToRecordAsync === 'function') {
        await audioRecorder.prepareToRecordAsync();
      }

      // 3. Iniciar a gravação
      await audioRecorder.record();
      setIsRecordingState(true);
    } catch (err) {
      console.error('Falha ao iniciar gravação', err);
      setIsRecordingState(false);
    }
  }

  async function stopRecording(): Promise<ParsedVoiceResult | null> {
    setIsProcessing(true);

    try {
      // 1. Parar a gravação
      await audioRecorder.stop();
      setIsRecordingState(false);

      // 2. Obter a URI do áudio gravado
      const uri = audioRecorder.uri;
      
      
      if (uri) {
        const rawText = await transcribeAudioWithGroq(uri);
        console.log(rawText);
        const parsed = parseVoiceIntent(rawText);
        setResult(parsed);
        return parsed;
      }
    } catch (error) {
      console.error('Erro no processamento de voz:', error);
    } finally {
      setIsRecordingState(false);
      setIsProcessing(false);
    }

    return null;
  }

  return {
    isRecording: isRecordingState || audioRecorder.isRecording,
    isProcessing,
    result,
    startRecording,
    stopRecording,
    clearResult: () => setResult(null),
  };
}