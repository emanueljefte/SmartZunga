import { useCallback, useState } from 'react';

/** Puxar a lista para baixo para atualizar (como no Facebook/TikTok). */
export function usePullRefresh(reload: () => Promise<unknown> | void) {
  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await reload();
    } catch {
      // mantém os dados atuais
    } finally {
      setRefreshing(false);
    }
  }, [reload]);
  return { refreshing, onRefresh };
}
