import theme from '@/src/constants/theme';
import { waitForDatabase } from '@/src/db/client';
import {
  isAppReady,
  refreshScheduledNotifications,
  routeForNotificationData,
  setPendingRoute,
  setupNotificationChannel,
} from '@/src/repositories/notifications.repository';
import {
  consumeTrustedSystemTransition,
  isLockEnabled,
  markBackgrounded,
  shouldRequireLockAfterForeground,
} from '@/src/services/security.service';
import { tryAutoBackup } from '@/src/sync/auto-backup';
import * as Notifications from 'expo-notifications';
import { router, SplashScreen, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef } from 'react';
import { AppState, AppStateStatus } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

SplashScreen.preventAutoHideAsync(); // impede esconder até estarmos prontos

export default function RootLayout() {
  const appState = useRef(AppState.currentState);

  useEffect(() => {
    // Esconde o splash nativo assim que a árvore de UI primária for montada
    SplashScreen.hideAsync().catch(() => {});
  }, []);

  // Gestão unificada do ciclo de vida da app (PIN + Auto-Backup)
  useEffect(() => {
    // Executa backup ao iniciar a app
    waitForDatabase().then(tryAutoBackup);

    const subscription = AppState.addEventListener('change', async (nextState: AppStateStatus) => {
      if (nextState.match(/background|inactive/)) {
        markBackgrounded(); // Regista o momento em que saiu
      }

      if (appState.current.match(/background|inactive/) && nextState === 'active') {
        // Trata o Auto-Backup em foreground
        waitForDatabase().then(tryAutoBackup);
        waitForDatabase().then(refreshScheduledNotifications);

        // Trata a verificação de PIN/Lockscreen
        if (consumeTrustedSystemTransition()) {
          // Voltou da câmara/galeria — não pede PIN, sem consumir o resto do fluxo
          appState.current = nextState;
          return;
        }

        const locked = await isLockEnabled();
        const needsLock = shouldRequireLockAfterForeground(); // Só pede se passou o tempo de tolerância

        if (locked && needsLock) {
          router.replace('/lock');
        }
      }

      appState.current = nextState;
    });

    return () => subscription.remove();
  }, []);

  // Notificações: canal Android criado logo no arranque; o toque leva à tela certa.
  useEffect(() => {
    setupNotificationChannel().catch(() => {});
  }, []);

  const lastResponse = Notifications.useLastNotificationResponse();
  useEffect(() => {
    if (!lastResponse) return;
    const route = routeForNotificationData(lastResponse.notification.request.content.data);
    if (!route) return;
    (async () => {
      // Com a app bloqueada (PIN) ou ainda a abrir, guarda o destino para depois.
      const locked = (await isLockEnabled()) && shouldRequireLockAfterForeground();
      if (isAppReady() && !locked) router.push(route as any);
      else setPendingRoute(route);
    })();
  }, [lastResponse]);

  return (
    <SafeAreaProvider>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <StatusBar style="dark" />
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: theme.colors.background },
          }}
        >
          <Stack.Screen name="index" />
          <Stack.Screen name="boas-vindas" />
          <Stack.Screen name="onboarding" />
          <Stack.Screen name="lock" />
          <Stack.Screen name="(tabs)" />
        </Stack>
      </GestureHandlerRootView>
    </SafeAreaProvider>
  );
}