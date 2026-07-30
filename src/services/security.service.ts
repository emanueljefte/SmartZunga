import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';

const PIN_KEY = 'app_pin';
const LOCK_ENABLED_KEY = 'lock_enabled';

// SecureStore (não settings/SQLite) porque isto é Keychain/Keystore nativo —
// criptografado pelo próprio sistema operativo, apropriado para segredo real.

export async function isLockEnabled(): Promise<boolean> {
  const value = await SecureStore.getItemAsync(LOCK_ENABLED_KEY);
  return value === 'true';
}

export async function setLockEnabled(enabled: boolean): Promise<void> {
  await SecureStore.setItemAsync(LOCK_ENABLED_KEY, String(enabled));
}

export async function hasPin(): Promise<boolean> {
  const pin = await SecureStore.getItemAsync(PIN_KEY);
  return !!pin;
}

export async function savePin(pin: string): Promise<void> {
  await SecureStore.setItemAsync(PIN_KEY, pin);
}

export async function verifyPin(pin: string): Promise<boolean> {
  const saved = await SecureStore.getItemAsync(PIN_KEY);
  return saved === pin;
}

export async function removePin(): Promise<void> {
  await SecureStore.deleteItemAsync(PIN_KEY);
  await setLockEnabled(false);
}

export async function isBiometricAvailable(): Promise<boolean> {
  const hasHardware = await LocalAuthentication.hasHardwareAsync();
  const isEnrolled = await LocalAuthentication.isEnrolledAsync();
  return hasHardware && isEnrolled;
}

// Biometria é sempre a 1ª tentativa (mais rápida); PIN é o fallback,
// nunca o contrário — impressão digital é 1 toque, PIN são 4 toques.
export async function authenticateWithBiometrics(): Promise<boolean> {
  const result = await LocalAuthentication.authenticateAsync({
    promptMessage: 'Confirma que és tu',
    cancelLabel: 'Usar PIN',
    disableDeviceFallback: true, // controlamos o fallback nós, não o sistema
  });
  return result.success;
}