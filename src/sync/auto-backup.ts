import { getAuthState } from '@/src/repositories/auth.repository';
import NetInfo from '@react-native-community/netinfo';

// Chamado no _layout.tsx raiz, ao ganhar foco a app — nunca pede nada
// à utilizadora, só corre se já existir conta E rede disponível.
export async function tryAutoBackup() {
  const { hasAccount } = await getAuthState();
  if (!hasAccount) return;

  const net = await NetInfo.fetch();
  if (!net.isConnected) return;

  // TODO: chamar o sync engine real (push da sync_queue) quando existir.
  // Por agora isto é só o gatilho — a implementação do push fica para
  // quando ligarmos o Supabase de facto.
  console.log('Auto-backup: condições reunidas, sincronização silenciosa iniciaria aqui.');
}