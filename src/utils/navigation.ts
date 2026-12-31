import { router } from 'expo-router';

/**
 * Sai de um ecrã criado a partir de outra tab (ex: "Novo Produto" aberto pelo
 * atalho da fatura). Antes usava `router.replace(returnTo)`, que deixava o
 * ecrã antigo vivo na pilha da sua tab — por isso a tela "ficava a guardar".
 * Agora: tira o ecrã da pilha e só depois volta a quem chamou.
 */
export function leaveToCaller(returnTo?: string | null) {
  if (router.canGoBack()) router.back();
  if (returnTo) {
    requestAnimationFrame(() => router.navigate(returnTo as any));
  }
}
