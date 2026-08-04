import { ScreenHeader } from '@/src/components/ScreenHeader';
import { COLORS } from '@/src/constants/colors';
import { db } from '@/src/db/client';
import { SavingsRepository } from '@/src/repositories/savings.repository';
import { useFocusEffect } from 'expo-router';
import { ArrowDownCircle, ArrowUpCircle, PiggyBank } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Alert, FlatList, Modal, Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';

const savingsRepo = new SavingsRepository(db);

type Transaction = { id: string; type: 'deposito' | 'levantamento'; amount: number; reason: string | null; auto: boolean; createdAt: Date };

export default function Poupanca() {
  const [balance, setBalance] = useState(0);
  const [history, setHistory] = useState<Transaction[]>([]);
  const [settings, setSettings] = useState({ percentage: 10, enabled: true });
  const [showWithdraw, setShowWithdraw] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [withdrawReason, setWithdrawReason] = useState('');
  const [tempPercentage, setTempPercentage] = useState('10');

  useFocusEffect(
    useCallback(() => {
      load();
    }, [])
  );

  async function load() {
    const [b, h, s] = await Promise.all([savingsRepo.getBalance(), savingsRepo.getHistory(), savingsRepo.getSettings()]);
    setBalance(b);
    setHistory(h);
    setSettings(s);
    setTempPercentage(String(s.percentage));
  }

  async function handleWithdraw() {
    const amount = Number(withdrawAmount);
    if (amount <= 0) return;

    try {
      await savingsRepo.withdraw(amount, withdrawReason.trim() || 'Levantamento');
      setWithdrawAmount('');
      setWithdrawReason('');
      setShowWithdraw(false);
      load();
    } catch {
      Alert.alert('Saldo insuficiente', 'Não tens esse valor guardado na poupança.');
    }
  }

  async function handleSaveSettings(enabled: boolean) {
    const percentage = Number(tempPercentage) || 0;
    await savingsRepo.updateSettings(percentage, enabled);
    setSettings({ percentage, enabled });
  }

  return (
    <View style={styles.container}>
      <ScreenHeader title="Poupança" onEdit={() => setShowSettings(true)} />

      <View style={styles.balanceCard}>
        <PiggyBank color={COLORS.accent} size={32} />
        <Text style={styles.balanceLabel}>Guardado</Text>
        <Text style={styles.balanceValue}>{balance.toLocaleString('pt-AO')} Kz</Text>

        {settings.enabled && (
          <Text style={styles.balanceMeta}>
            A reservar {settings.percentage}% de cada venda recebida automaticamente
          </Text>
        )}

        <Pressable style={styles.withdrawBtn} onPress={() => setShowWithdraw(true)}>
          <Text style={styles.withdrawBtnText}>Levantar para emergência</Text>
        </Pressable>
      </View>

      <Text style={styles.historyTitle}>Histórico</Text>

      {history.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyText}>Ainda sem movimentos na poupança</Text>
        </View>
      ) : (
        <FlatList
          data={history}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          renderItem={({ item }) => (
            <View style={styles.row}>
              {item.type === 'deposito' ? (
                <ArrowDownCircle color={COLORS.primary} size={20} />
              ) : (
                <ArrowUpCircle color={COLORS.danger} size={20} />
              )}
              <View style={styles.rowInfo}>
                <Text style={styles.rowReason}>{item.reason}</Text>
                <Text style={styles.rowDate}>
                  {new Date(item.createdAt).toLocaleDateString('pt-AO', { day: '2-digit', month: 'short' })}
                  {item.auto ? ' · automático' : ''}
                </Text>
              </View>
              <Text style={[styles.rowAmount, item.type === 'levantamento' && styles.rowAmountNegative]}>
                {item.type === 'deposito' ? '+' : '-'}{item.amount.toLocaleString('pt-AO')} Kz
              </Text>
            </View>
          )}
        />
      )}

      {/* Modal de levantamento */}
      <Modal visible={showWithdraw} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>Levantar da poupança</Text>
            <Text style={styles.modalSubtitle}>Tens {balance.toLocaleString('pt-AO')} Kz guardados</Text>

            <TextInput
              style={styles.modalInput}
              placeholder="Valor"
              placeholderTextColor={COLORS.textMuted}
              keyboardType="numeric"
              value={withdrawAmount}
              onChangeText={setWithdrawAmount}
              autoFocus
            />
            <TextInput
              style={[styles.modalInput, styles.modalInputSecondary]}
              placeholder="Motivo (ex: remédio, emergência)"
              placeholderTextColor={COLORS.textMuted}
              value={withdrawReason}
              onChangeText={setWithdrawReason}
            />

            <View style={styles.modalActions}>
              <Pressable style={styles.modalCancel} onPress={() => setShowWithdraw(false)}>
                <Text style={styles.modalCancelText}>Cancelar</Text>
              </Pressable>
              <Pressable style={styles.modalConfirm} onPress={handleWithdraw}>
                <Text style={styles.modalConfirmText}>Confirmar</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Modal de definições da poupança */}
      <Modal visible={showSettings} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>Definições da poupança</Text>

            <View style={styles.switchRow}>
              <Text style={styles.switchLabel}>Reservar automaticamente</Text>
              <Switch
                value={settings.enabled}
                onValueChange={handleSaveSettings}
                trackColor={{ false: COLORS.surfaceAlt, true: COLORS.primary }}
              />
            </View>

            <Text style={styles.modalSubtitle}>Percentagem de cada venda recebida</Text>
            <TextInput
              style={styles.modalInput}
              keyboardType="numeric"
              value={tempPercentage}
              onChangeText={setTempPercentage}
              onBlur={() => handleSaveSettings(settings.enabled)}
            />

            <Pressable style={styles.modalConfirm} onPress={() => setShowSettings(false)}>
              <Text style={styles.modalConfirmText}>Fechar</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  balanceCard: { backgroundColor: COLORS.surface, borderRadius: 16, padding: 20, marginHorizontal: 20, alignItems: 'center', gap: 4 },
  balanceLabel: { color: COLORS.textMuted, fontSize: 13, marginTop: 6 },
  balanceValue: { color: COLORS.accent, fontSize: 32, fontWeight: '700' },
  balanceMeta: { color: COLORS.textMuted, fontSize: 12, textAlign: 'center', marginTop: 6, paddingHorizontal: 12 },
  withdrawBtn: { backgroundColor: COLORS.surfaceAlt, borderRadius: 12, paddingVertical: 12, paddingHorizontal: 20, marginTop: 16 },
  withdrawBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '600' },
  historyTitle: { color: COLORS.textMuted, fontSize: 13, fontWeight: '600', textTransform: 'uppercase', marginHorizontal: 20, marginTop: 24, marginBottom: 8 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  emptyText: { color: COLORS.textMuted, fontSize: 14 },
  list: { paddingHorizontal: 20, gap: 8, paddingBottom: 40 },
  row: { backgroundColor: COLORS.surface, borderRadius: 12, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 10 },
  rowInfo: { flex: 1 },
  rowReason: { color: '#FFFFFF', fontSize: 14 },
  rowDate: { color: COLORS.textMuted, fontSize: 12, marginTop: 2 },
  rowAmount: { color: COLORS.primary, fontSize: 14, fontWeight: '700' },
  rowAmountNegative: { color: COLORS.danger },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center' },
  modalBox: { backgroundColor: COLORS.surface, borderRadius: 16, padding: 20, width: '85%' },
  modalTitle: { color: '#FFFFFF', fontSize: 16, fontWeight: '600' },
  modalSubtitle: { color: COLORS.textMuted, fontSize: 13, marginTop: 4, marginBottom: 10 },
  modalInput: { backgroundColor: COLORS.background, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 14, fontSize: 16, color: '#FFFFFF' },
  modalInputSecondary: { marginTop: 10 },
  modalActions: { flexDirection: 'row', gap: 10, marginTop: 16 },
  modalCancel: { flex: 1, backgroundColor: COLORS.background, borderRadius: 12, paddingVertical: 12, alignItems: 'center' },
  modalCancelText: { color: COLORS.textMuted, fontSize: 14, fontWeight: '600' },
  modalConfirm: { flex: 1, backgroundColor: COLORS.primary, borderRadius: 12, padding: 16, alignItems: 'center', marginTop: 12 },
  modalConfirmText: { color: '#FFFFFF', fontSize: 14, fontWeight: '600' },
  switchRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8, marginBottom: 4 },
  switchLabel: { color: '#FFFFFF', fontSize: 14 },
});