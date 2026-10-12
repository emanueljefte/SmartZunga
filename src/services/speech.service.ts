import { ExpoSpeechRecognitionModule } from 'expo-speech-recognition';

export async function requestSpeechPermission(): Promise<boolean> {
  const result = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
  return result.granted;
}

export function startListening() {
  ExpoSpeechRecognitionModule.start({
    lang: 'pt-PT', // mesmo fallback que já usamos no resto do app
    interimResults: false,
    continuous: false,
  });
}

export function stopListening() {
  ExpoSpeechRecognitionModule.stop();
}