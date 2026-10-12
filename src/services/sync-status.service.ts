
import NetInfo from '@react-native-community/netinfo';
import { getAuthState } from './auth.service';

export type SyncStatus = 'synced' | 'offline' | 'no_account';

export async function getSyncStatus(): Promise<SyncStatus> {
  const { hasAccount } = await getAuthState();
  if (!hasAccount) return 'no_account'; // sem conta = não há "sincronizado" a mostrar

  const net = await NetInfo.fetch();
  return net.isConnected ? 'synced' : 'offline';
}