import { ScreenHeader } from '@/src/components/ScreenHeader';
import { COLORS } from '@/src/constants/colors';
import { requestNotificationPermission, scheduleDailySummary } from '@/src/repositories/notifications.repository';
import {
  getLowStockThreshold,
  getSettingValue,
  saveBusinessInfo,
  setLowStockThreshold,
} from '@/src/repositories/settings.repository';
import { hasPin, isLockEnabled, removePin, setLockEnabled } from '@/src/services/security.service';
import * as Notifications from 'expo-notifications';
import { router, useFocusEffect } from 'expo-router';
import { AlertTriangle, Bell, Info, LockIcon, Store } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';


const APP_VERSION = '1.0.0'; // TODO: puxar de app.json via expo-constants quando fizer sentido

export default function Definicoes() {
  const [businessName, setBusinessName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [threshold, setThreshold] = useState('5');
  const [saving, setSaving] = useState(false);
  const [notifEnabled, setNotifEnabled] = useState(false);
  const [lockEnabled, setLockEnabledState] = useState(false);
  const [pinExists, setPinExists] = useState(false);

  useFocusEffect(
    useCallback(() => {
      isLockEnabled().then(setLockEnabledState);
      hasPin().then(setPinExists);
      load();
      Notifications.getAllScheduledNotificationsAsync().then((n) => setNotifEnabled(n.length > 0));
    }, [])
  );

  async function load() {
    const [biz, owner, low] = await Promise.all([
      getSettingValue('business_name'),
      getSettingValue('owner_name'),
      getLowStockThreshold(),
    ]);
    setBusinessName(biz ?? '');
    setOwnerName(owner ?? '');
    setThreshold(String(low));
  }

  async function handleToggleLock(value: boolean) {
    if (value && !pinExists) {
      router.push('/(tabs)/mais/definicoes/criar-pin');
      return;
    }
    await setLockEnabled(value);
    setLockEnabledState(value);
  }

  async function handleRemovePin() {
    Alert.alert('Remover PIN', 'A app deixa de pedir código ao abrir.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Remover',
        style: 'destructive',
        onPress: async () => {
          await removePin();
          setLockEnabledState(false);
          setPinExists(false);
        },
      },
    ]);
  }

  async function handleToggleNotif(value: boolean) {
    if (value) {
      const granted = await requestNotificationPermission();
      if (!granted) {
        Alert.alert('Permissão necessária', 'Ativa as notificações nas definições do telemóvel.');
        return;
      }
      await scheduleDailySummary();
    } else {
      await Notifications.cancelAllScheduledNotificationsAsync();
    }
    setNotifEnabled(value);
  }

  async function handleSaveBusiness() {
    if (!businessName.trim() || saving) return;
    setSaving(true);
    await saveBusinessInfo(businessName.trim(), ownerName.trim() || undefined);
    setSaving(false);
  }

  async function handleSaveThreshold() {
    const value = Number(threshold);
    if (value < 0) return;
    await setLowStockThreshold(value);
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <ScreenHeader title='Definições' />

      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Store color="#8A8A8A" size={16} />
          <Text style={styles.sectionTitle}>Negócio</Text>
        </View>

        <Text style={styles.label}>Nome do negócio</Text>
        <TextInput
          style={styles.input}
          value={businessName}
          onChangeText={setBusinessName}
          onBlur={handleSaveBusiness}
          placeholder="Ex: Loja da Maria"
          placeholderTextColor="#8A8A8A"
        />

        <Text style={styles.label}>Teu nome</Text>
        <TextInput
          style={styles.input}
          value={ownerName}
          onChangeText={setOwnerName}
          onBlur={handleSaveBusiness}
          placeholder="Opcional"
          placeholderTextColor="#8A8A8A"
        />
      </View>

      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <AlertTriangle color="#8A8A8A" size={16} />
          <Text style={styles.sectionTitle}>Estoque</Text>
        </View>

        <Text style={styles.label}>Avisar quando o estoque for menor ou igual a</Text>
        <TextInput
          style={styles.input}
          value={threshold}
          onChangeText={setThreshold}
          onBlur={handleSaveThreshold}
          keyboardType="numeric"
        />
      </View>

      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Info color="#8A8A8A" size={16} />
          <Text style={styles.sectionTitle}>Sobre</Text>
        </View>
        <Text style={styles.aboutText}>Versão {APP_VERSION}</Text>
      </View>

      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Bell color={COLORS.textMuted} size={16} />
          <Text style={styles.sectionTitle}>Notificações</Text>
        </View>
        <View style={styles.switchRow}>
          <Text style={styles.switchLabel}>Resumo do dia às 20h</Text>
          <Switch
            value={notifEnabled}
            onValueChange={handleToggleNotif}
            trackColor={{ false: COLORS.surfaceAlt, true: COLORS.primary }}
          />
        </View>
      </View>
      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <LockIcon color={COLORS.textMuted} size={16} />
          <Text style={styles.sectionTitle}>Segurança</Text>
        </View>
        <View style={styles.switchRow}>
          <Text style={styles.switchLabel}>Pedir PIN ao abrir a app</Text>
          <Switch value={lockEnabled} onValueChange={handleToggleLock} trackColor={{ false: COLORS.surfaceAlt, true: COLORS.primary }} />
        </View>
        {pinExists && (
          <Pressable onPress={handleRemovePin}>
            <Text style={styles.dangerLink}>Remover PIN</Text>
          </Pressable>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: 20, gap: 20, paddingBottom: 40 },
  title: { color: '#FFFFFF', fontSize: 22, fontWeight: '700' },
  section: { backgroundColor: COLORS.surface, borderRadius: 16, padding: 18, gap: 6 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  sectionTitle: { color: '#8A8A8A', fontSize: 13, fontWeight: '600', textTransform: 'uppercase' },
  label: { color: '#8A8A8A', fontSize: 13, marginTop: 10, marginBottom: 6 },
  input: { backgroundColor: COLORS.background, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 14, fontSize: 15, color: '#FFFFFF' },
  aboutText: { color: '#8A8A8A', fontSize: 14 },
  switchRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 8 },
  switchLabel: { color: '#FFFFFF', fontSize: 14 },
  dangerLink: { color: COLORS.danger, fontSize: 13, fontWeight: '600', marginTop: 10 },
});