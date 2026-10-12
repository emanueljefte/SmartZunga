import NetInfo from '@react-native-community/netinfo';
import { getAuthState } from '../services/auth.service';
import { pushPendingChanges } from './sync-engine';

export async function tryAutoBackup() {
  const { hasAccount, pendingChanges } = await getAuthState();
  if (!hasAccount || pendingChanges === 0) return;

  const net = await NetInfo.fetch();
  if (!net.isConnected) return;

  await pushPendingChanges();
}