import { COLORS } from '@/src/constants/colors';
import { Tabs } from 'expo-router';
import { FileText, Home, Menu, Package, Wallet } from 'lucide-react-native';
import { StyleSheet } from 'react-native';

const COLOR = {
  active: COLORS.primary,
  inactive: '#8A8A8A',
  background: COLORS.background,
  border: COLORS.surface,
};

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: COLOR.active,
        tabBarInactiveTintColor: COLOR.inactive,
        tabBarStyle: styles.tabBar,
        tabBarShowLabel: true,
        tabBarLabelStyle: styles.label,
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Início', tabBarIcon: ({ color, size }) => <Home color={color} size={size} /> }} />
      <Tabs.Screen name="faturas" options={{ title: 'Faturas', tabBarIcon: ({ color, size }) => <FileText color={color} size={size} /> }} />
      <Tabs.Screen name="estoque" options={{ title: 'Estoque', tabBarIcon: ({ color, size }) => <Package color={color} size={size} /> }} />
      <Tabs.Screen name="gastos" options={{ title: 'Gastos', tabBarIcon: ({ color, size }) => <Wallet color={color} size={size} /> }} />
      <Tabs.Screen name="mais" options={{ title: 'Mais', tabBarIcon: ({ color, size }) => <Menu color={color} size={size} /> }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  tabBar: { backgroundColor: COLORS.background, borderTopColor: COLORS.border, borderTopWidth: 1, height: 64, paddingBottom: 8, paddingTop: 8 },
  label: { fontSize: 11, fontWeight: '500' },
});