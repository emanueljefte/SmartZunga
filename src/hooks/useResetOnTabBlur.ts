import { useNavigation } from 'expo-router';
import { useEffect, useRef } from 'react';

/**
 * Limpa o estado "temporário" (pesquisa, filtros digitados) quando o utilizador
 * SAI desta tab — mas não quando abre um detalhe dentro da mesma tab (aí a
 * pesquisa tem de continuar ao voltar). Só ecrãs com `returnTo` devem lembrar
 * quem os chamou; o resto começa sempre limpo.
 */
export function useResetOnTabBlur(reset: () => void) {
  const navigation = useNavigation();
  const resetRef = useRef(reset);
  resetRef.current = reset;

  useEffect(() => {
    // sobe até ao ecrã que pertence ao navegador de tabs
    let nav: any = navigation;
    while (nav && nav.getState?.().type !== 'tab') nav = nav.getParent?.();
    if (!nav) return;
    return nav.addListener('blur', () => resetRef.current());
  }, [navigation]);
}
