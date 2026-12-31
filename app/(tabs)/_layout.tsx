import { theme } from '@/src/constants/theme';
import { askPermissionOnce, consumePendingRoute, markAppReady, refreshScheduledNotifications, setupNotificationChannel } from '@/src/repositories/notifications.repository';
import { Href, router, Tabs } from 'expo-router';
import { useEffect } from 'react';
import { FileText, Home, Menu, Package, Wallet } from 'lucide-react-native';
import { Platform, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

function resetToRoot(path: Href) {
  return {
    tabPress: () => {
      router.dismissTo(path);
    },
  };
}

export default function TabsLayout() {
  const insets = useSafeAreaInsets();

  useEffect(() => {
    markAppReady();
    // Toque numa notificação com a app fechada: vai agora para a tela certa.
    const pending = consumePendingRoute();
    if (pending) setTimeout(() => router.push(pending as any), 350);
    setupNotificationChannel()
      .then(askPermissionOnce)
      .then(refreshScheduledNotifications)
      .catch(() => {});
  }, []);

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: theme.colors.primary,
        tabBarInactiveTintColor: theme.colors.onSurfaceVariant,
        tabBarStyle: {...styles.tabBar, height: 64 + insets.bottom, paddingBottom: insets.bottom > 0 ? insets.bottom : 8},
        tabBarShowLabel: true,
        tabBarLabelStyle: styles.label,
        tabBarItemStyle: styles.tabItem,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Início',
          tabBarIcon: ({ color, size }) => <Home color={color} size={size ?? 22} />,
        }}
      />
      <Tabs.Screen
        name="faturas"
        options={{
          title: 'Faturas',
          tabBarIcon: ({ color, size }) => <FileText color={color} size={size ?? 22} />,
        }}
        listeners={resetToRoot('/(tabs)/faturas')}
      />
      <Tabs.Screen
        name="estoque"
        options={{
          title: 'Estoque',
          tabBarIcon: ({ color, size }) => <Package color={color} size={size ?? 22} />,
        }}
        listeners={resetToRoot('/(tabs)/estoque')}
      />
      <Tabs.Screen
        name="gastos"
        options={{
          title: 'Caixa',
          tabBarIcon: ({ color, size }) => <Wallet color={color} size={size ?? 22} />,
        }}
        listeners={resetToRoot('/(tabs)/gastos')}
      />
      <Tabs.Screen
        name="mais"
        options={{
          title: 'Mais',
          tabBarIcon: ({ color, size }) => <Menu color={color} size={size ?? 22} />,
        }}
        listeners={resetToRoot('/(tabs)/mais')}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  tabBar: {
    backgroundColor: theme.colors.surfaceContainerLowest,
    borderTopWidth: 1,
    borderTopColor: theme.colors.outlineVariant,
    height: Platform.OS === 'ios' ? 88 : 68,
    paddingTop: theme.spacing.stackSm,
    paddingBottom: Platform.OS === 'ios' ? 28 : theme.spacing.stackSm,
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
  },
  label: {
    ...theme.typography.labelBold,
    fontSize: 12,
    marginTop: 2,
  },
  tabItem: {
    paddingVertical: 2,
  },
});