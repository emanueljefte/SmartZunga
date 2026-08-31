import { DismissKeyboardView } from '@/src/components/DismissKeyboardView';
import { theme } from '@/src/constants/theme';
import { db } from '@/src/db/client';
import { SavingsRepository } from '@/src/repositories/savings.repository';
import { getSettingValue } from '@/src/repositories/settings.repository';
import { router, useFocusEffect } from 'expo-router';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  Edit2,
  Flag,
  PiggyBank,
  PlusCircle,
  RefreshCw,
  X
} from 'lucide-react-native';
import { useCallback, useState } from 'react';
import {
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';

const savingsRepo = new SavingsRepository(db);

type Goal = { title: string; targetAmount: number; currentAmount: number; percentage: number } | null;

type Transaction = {
  id: string;
  type: 'deposito' | 'levantamento';
  amount: number;
  reason: string | null;
  auto: boolean;
  createdAt: Date;
};

export default function Poupanca() {

  const [settings, setSettings] = useState({ percentage: 10, enabled: true });

  const [showDeposit, setShowDeposit] = useState(false);
  const [showWithdraw, setShowWithdraw] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [balance, setBalance] = useState(0);
  const [history, setHistory] = useState<Transaction[]>([]);
  const [depositAmount, setDepositAmount] = useState('');
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [withdrawReason, setWithdrawReason] = useState('');
  const [tempPercentage, setTempPercentage] = useState('10');
  const [goal, setGoal] = useState<Goal>(null);
  const [showGoalModal, setShowGoalModal] = useState(false);
  const [goalTitle, setGoalTitle] = useState('');
  const [goalAmount, setGoalAmount] = useState('');
  const [businessName, setBusinessName] = useState('SmartZunga');

  useFocusEffect(
    useCallback(() => {
      load();
    }, [])
  );

  async function load() {
    const biz = await getSettingValue('business_name');
    if (biz) setBusinessName(biz);
    const [b, h, s, g] = await Promise.all([
      savingsRepo.getBalance(),
      savingsRepo.getHistory(),
      savingsRepo.getSettings(),
      savingsRepo.getGoalProgress(),
    ]);
    setBalance(b);
    setHistory(h);
    setSettings(s);
    setTempPercentage(String(s.percentage));
    setGoal(g);
    if (g) {
      setGoalTitle(g.title);
      setGoalAmount(String(g.targetAmount));
    }
  }

  async function handleSaveGoal() {
    const amount = Number(goalAmount);
    if (!goalTitle.trim() || amount <= 0) return;

    await savingsRepo.setGoal(goalTitle.trim(), amount);
    setShowGoalModal(false);
    await load();
  }

  async function handleDeposit() {
    const amount = Number(depositAmount);
    if (amount <= 0) return;

    try {
      await savingsRepo.deposit(amount, 'Depósito Manual');
      setDepositAmount('');
      setShowDeposit(false);
      await load();
    } catch {
      Alert.alert('Erro', 'Não foi possível efetuar o depósito.');
    }
  }

  async function handleWithdraw() {
    const amount = Number(withdrawAmount);
    if (amount <= 0) return;

    if (amount > balance) {
      Alert.alert('Saldo insuficiente', 'Não tens esse valor guardado na poupança.');
      return;
    }

    try {
      await savingsRepo.withdraw(amount, withdrawReason.trim() || 'Levantamento Manual');
      setWithdrawAmount('');
      setWithdrawReason('');
      setShowWithdraw(false);
      await load();
    } catch {
      Alert.alert('Erro', 'Não foi possível efetuar o levantamento.');
    }
  }

  async function handleSaveSettings(enabled: boolean) {
    const percentage = Number(tempPercentage) || 0;
    await savingsRepo.updateSettings(percentage, enabled);
    setSettings({ percentage, enabled });
  }

  return (
    <View style={styles.container}>
      {/* 1. Header do Brand ZungaFacil */}
      <View style={styles.header}>
        <Pressable style={styles.backBtn} onPress={() => router.back()} hitSlop={12}>
          <ArrowLeft size={22} color={theme.colors.onBackground} />
        </Pressable>
        <Text style={styles.headerTitle}>Poupança</Text>
        <View style={{ width: 40 }} />
      </View>

      <FlatList
        keyboardShouldPersistTaps="handled"
        data={history}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          <>
            {/* 2. Card Principal: Saldo da Poupança */}
            <View style={styles.balanceCard}>
              <View style={styles.balanceTitleRow}>
                <PiggyBank size={18} color={theme.colors.tertiary} />
                <Text style={styles.balanceLabel}>Saldo da Poupança</Text>
              </View>

              <Text style={styles.balanceValue}>
                {balance.toLocaleString('pt-AO')}{' '}
                <Text style={styles.balanceCurrency}>Kz</Text>
              </Text>

              {/* Botão Depositar */}
              <Pressable
                style={styles.primaryDepositBtn}
                onPress={() => setShowDeposit(true)}
              >
                <PlusCircle size={20} color="#fff" />
                <Text style={styles.primaryDepositBtnText}>Depositar</Text>
              </Pressable>

              {/* Botão Levantamento Manual */}
              <Pressable
                style={styles.secondaryWithdrawBtn}
                onPress={() => setShowWithdraw(true)}
              >
                <ArrowUp size={18} color={theme.colors.onBackground} />
                <Text style={styles.secondaryWithdrawBtnText}>
                  Levantamento Manual
                </Text>
              </Pressable>
            </View>

            {/* 3. Card Poupança Automática */}
            <View style={styles.cardSection}>
              <View style={styles.autoSavingsRow}>
                <View style={styles.autoSavingsLeft}>
                  <View style={styles.iconCircle}>
                    <RefreshCw size={20} color={theme.colors.primary} />
                  </View>

                  <View style={styles.autoSavingsTextGroup}>
                    <Text style={styles.cardTitle}>Poupança Automática</Text>
                    <View style={styles.subtitleWithEdit}>
                      <Text style={styles.cardSubtitle}>
                        Poupar {settings.percentage}% de cada venda
                      </Text>
                      <Pressable
                        onPress={() => setShowSettings(true)}
                        hitSlop={8}
                        style={styles.editIconBtn}
                      >
                        <Edit2 size={14} color={theme.colors.primary} />
                      </Pressable>
                    </View>
                  </View>
                </View>

                <Switch
                  value={settings.enabled}
                  onValueChange={(val) => handleSaveSettings(val)}
                  trackColor={{
                    false: theme.colors.surfaceContainerHigh,
                    true: theme.colors.primary,
                  }}
                  thumbColor={theme.colors.onPrimary}
                />
              </View>
            </View>

            {/* 4. Card Próximo Objetivo */}
            {goal ? (
              <Pressable style={styles.cardSection} onPress={() => setShowGoalModal(true)}>
                <View style={styles.goalHeader}>
                  <View style={styles.goalLeft}>
                    <View style={styles.goalIconCircle}>
                      <Flag size={20} color={theme.colors.tertiary} />
                    </View>
                    <Text style={styles.goalTitle}>Meta: {goal.title}</Text>
                  </View>
                  <Text style={styles.goalPercentage}>{goal.percentage}%</Text>
                </View>

                <View style={styles.goalProgressTrack}>
                  <View style={[styles.goalProgressFill, { width: `${goal.percentage}%` }]} />
                </View>

                <Text style={styles.goalAmountText}>
                  {goal.currentAmount.toLocaleString('pt-AO')} de {goal.targetAmount.toLocaleString('pt-AO')} Kz
                </Text>
              </Pressable>
            ) : (
              <Pressable style={styles.cardSection} onPress={() => setShowGoalModal(true)}>
                <View style={styles.goalHeader}>
                  <View style={styles.goalLeft}>
                    <View style={styles.goalIconCircle}>
                      <Flag size={20} color={theme.colors.tertiary} />
                    </View>
                    <Text style={styles.goalTitle}>Definir uma meta de poupança</Text>
                  </View>
                </View>
              </Pressable>
            )}

            {/* 5. Título da Seção Atividade Recente */}
            <Text style={styles.sectionTitle}>Atividade Recente</Text>
          </>
        }
        renderItem={({ item }) => (
          <View style={styles.historyCard}>
            <View
              style={[
                styles.historyIconCircle,
                item.type === 'deposito'
                  ? styles.historyIconDeposit
                  : styles.historyIconWithdraw,
              ]}
            >
              {item.type === 'deposito' ? (
                <ArrowDown size={20} color={theme.colors.primary} />
              ) : (
                <ArrowUp size={20} color={theme.colors.error} />
              )}
            </View>

            <View style={styles.historyInfo}>
              <Text style={styles.historyReason}>
                {item.type === 'deposito'
                  ? 'Depósito Automático'
                  : 'Levantamento Manual'}
              </Text>
              <Text style={styles.historyDate}>
                {item.reason ??
                  new Date(item.createdAt).toLocaleDateString('pt-AO', {
                    day: '2-digit',
                    month: 'short',
                  })}
              </Text>
            </View>

            <Text
              style={[
                styles.historyAmount,
                item.type === 'deposito'
                  ? styles.historyAmountDeposit
                  : styles.historyAmountWithdraw,
              ]}
            >
              {item.type === 'deposito' ? '+ ' : '- '}
              {item.amount.toLocaleString('pt-AO')} Kz
            </Text>
          </View>
        )}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Text style={styles.emptyText}>Ainda sem movimentos na poupança</Text>
          </View>
        }
      />

      {/* Modal: Depositar */}
      <Modal visible={showDeposit} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Depositar na Poupança</Text>
              <Pressable onPress={() => setShowDeposit(false)} hitSlop={10}>
                <X size={20} color={theme.colors.onSurfaceVariant} />
              </Pressable>
            </View>

            <View style={styles.modalInputWrapper}>
              <Text style={styles.modalCurrencyPrefix}>Kz</Text>
              <TextInput
                style={styles.modalInputCurrency}
                placeholder="0"
                placeholderTextColor={theme.colors.outline}
                keyboardType="numeric"
                value={depositAmount}
                onChangeText={setDepositAmount}
                autoFocus
              />
            </View>

            <Pressable style={styles.modalPrimaryBtn} onPress={handleDeposit}>
              <Text style={styles.modalPrimaryBtnText}>Confirmar Depósito</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Modal: Levantamento */}
      <Modal visible={showWithdraw} transparent animationType="fade">
        <DismissKeyboardView>
          <KeyboardAvoidingView
            style={{ flex: 1 }}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 20}
          >
            <View style={styles.modalOverlay}>
              <View style={styles.modalBox}>
                <View style={styles.modalHeader}>
                  <Text style={styles.modalTitle}>Levantar da Poupança</Text>
                  <Pressable onPress={() => setShowWithdraw(false)} hitSlop={10}>
                    <X size={20} color={theme.colors.onSurfaceVariant} />
                  </Pressable>
                </View>
                <Text style={styles.modalSubtitle}>
                  Disponível: {balance.toLocaleString('pt-AO')} Kz
                </Text>
                <Text style={styles.modalHint}>
                  Isto não move dinheiro — apenas regista que decidiste usar este valor que tinhas reservado.
                </Text>
                <View style={styles.modalInputWrapper}>
                  <Text style={styles.modalCurrencyPrefix}>Kz</Text>
                  <TextInput
                    style={styles.modalInputCurrency}
                    placeholder="0"
                    placeholderTextColor={theme.colors.outline}
                    keyboardType="numeric"
                    value={withdrawAmount}
                    onChangeText={setWithdrawAmount}
                  />
                </View>

                <TextInput
                  style={styles.modalInputText}
                  placeholder="Motivo (ex: emergência, remédio)"
                  placeholderTextColor={theme.colors.outline}
                  value={withdrawReason}
                  onChangeText={setWithdrawReason}
                />

                <Pressable style={styles.modalPrimaryBtn} onPress={handleWithdraw}>
                  <Text style={styles.modalPrimaryBtnText}>Confirmar Levantamento</Text>
                </Pressable>
              </View>
            </View>
          </KeyboardAvoidingView>
        </DismissKeyboardView>
      </Modal>

      {/* Modal: Definições da Poupança */}
      <Modal visible={showSettings} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Configurar Poupança</Text>
              <Pressable onPress={() => setShowSettings(false)} hitSlop={10}>
                <X size={20} color={theme.colors.onSurfaceVariant} />
              </Pressable>
            </View>

            <View style={styles.switchModalRow}>
              <Text style={styles.switchModalLabel}>Reservar automaticamente</Text>
              <Switch
                value={settings.enabled}
                onValueChange={(val) => setSettings((prev) => ({ ...prev, enabled: val }))} // só atualiza estado local, não grava ainda
                trackColor={{ false: theme.colors.surfaceContainerHigh, true: theme.colors.primary }}
                thumbColor={theme.colors.onPrimary}
              />
            </View>

            <Text style={styles.modalSubtitle}>Percentagem a reter de cada venda (%)</Text>

            <TextInput
              style={styles.modalInputText}
              keyboardType="numeric"
              value={tempPercentage}
              onChangeText={setTempPercentage}
            />

            <Pressable
              style={styles.modalPrimaryBtn}
              onPress={async () => {
                await handleSaveSettings(settings.enabled); // grava percentagem + enabled juntos, de facto
                setShowSettings(false);
              }}
            >
              <Text style={styles.modalPrimaryBtnText}>Guardar Alterações</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Modal de definição/edição de meta — novo, mesmo padrão dos outros modais */}
      <Modal visible={showGoalModal} transparent animationType="fade">
        <DismissKeyboardView>
          <KeyboardAvoidingView
            style={{ flex: 1 }}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 20}
          >
            <View style={styles.modalOverlay}>
              <View style={styles.modalBox}>
                <View style={styles.modalHeader}>
                  <Text style={styles.modalTitle}>Meta de Poupança</Text>
                  <Pressable onPress={() => setShowGoalModal(false)} hitSlop={10}>
                    <X size={20} color={theme.colors.onSurfaceVariant} />
                  </Pressable>
                </View>

                <Text style={styles.modalSubtitle}>O que estás a poupar para?</Text>
                <TextInput
                  style={styles.modalInputText}
                  placeholder="Ex: Nova Bolsa, Telefone"
                  placeholderTextColor={theme.colors.outline}
                  value={goalTitle}
                  onChangeText={setGoalTitle}
                />

                <Text style={styles.modalSubtitle}>Quanto custa? (Kz)</Text>
                <View style={styles.modalInputWrapper}>
                  <Text style={styles.modalCurrencyPrefix}>Kz</Text>
                  <TextInput
                    style={styles.modalInputCurrency}
                    placeholder="0"
                    placeholderTextColor={theme.colors.outline}
                    keyboardType="numeric"
                    value={goalAmount}
                    onChangeText={setGoalAmount}
                  />
                </View>

                <Pressable
                  style={[styles.modalPrimaryBtn, (!goalTitle.trim() || Number(goalAmount) <= 0) && styles.modalPrimaryBtnDisabled]}
                  onPress={handleSaveGoal}
                  disabled={!goalTitle.trim() || Number(goalAmount) <= 0}
                >
                  <Check size={18} color={theme.colors.onPrimary} />
                  <Text style={styles.modalPrimaryBtnText}>Guardar Meta</Text>
                </Pressable>
              </View>
            </View>
          </KeyboardAvoidingView>
        </DismissKeyboardView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: theme.spacing.marginMobile,
    paddingTop: theme.spacing.stackLg,
    paddingBottom: theme.spacing.stackMd,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.surfaceContainer,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: theme.rounded.full,
    backgroundColor: theme.colors.surfaceContainerLow,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: {
    ...theme.typography.headlineLg,
    color: theme.colors.onBackground,
    fontSize: 20,
    fontWeight: '700',
  },
  headerUserBtn: {
    width: 38,
    height: 38,
    borderRadius: theme.rounded.full,
    backgroundColor: theme.colors.surfaceContainerLow,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerBrandTitle: {
    ...theme.typography.headlineLg,
    color: theme.colors.onBackground,
    fontSize: 22,
    fontWeight: '800',
  },
  headerBrandAccent: {
    color: theme.colors.primaryFixedDim,
  },
  headerNotifBtn: {
    width: 38,
    height: 38,
    borderRadius: theme.rounded.full,
    backgroundColor: theme.colors.surfaceContainerLow,
    justifyContent: 'center',
    alignItems: 'center',
  },
  listContent: {
    paddingHorizontal: theme.spacing.marginMobile,
    paddingTop: theme.spacing.stackLg,
    paddingBottom: 40,
  },
  balanceCard: {
    backgroundColor: theme.colors.surfaceContainerLowest,
    borderRadius: theme.rounded.lg,
    padding: theme.spacing.stackLg,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
    marginBottom: theme.spacing.stackMd,
  },
  balanceTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  balanceLabel: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
    fontSize: 14,
  },
  balanceValue: {
    ...theme.typography.headlineLg,
    color: theme.colors.tertiary,
    fontSize: 32,
    fontWeight: '800',
    marginBottom: theme.spacing.stackLg,
  },
  balanceCurrency: {
    fontSize: 22,
    fontWeight: '600',
  },
  primaryDepositBtn: {
    height: 52,
    backgroundColor: theme.colors.primary,
    borderRadius: theme.rounded.full,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    marginBottom: theme.spacing.stackSm,
  },
  primaryDepositBtnText: {
    ...theme.typography.mobileAction,
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
  },
  secondaryWithdrawBtn: {
    height: 48,
    backgroundColor: theme.colors.surfaceContainerLow,
    borderRadius: theme.rounded.full,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
  },
  secondaryWithdrawBtnText: {
    ...theme.typography.labelBold,
    color: theme.colors.onBackground,
    fontSize: 14,
  },
  cardSection: {
    backgroundColor: theme.colors.surfaceContainerLowest,
    borderRadius: theme.rounded.lg,
    padding: theme.spacing.stackLg,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
    marginBottom: theme.spacing.stackMd,
  },
  autoSavingsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  autoSavingsLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.stackMd,
    flex: 1,
  },
  iconCircle: {
    width: 44,
    height: 44,
    borderRadius: theme.rounded.full,
    backgroundColor: theme.colors.surfaceContainerLow,
    justifyContent: 'center',
    alignItems: 'center',
  },
  autoSavingsTextGroup: {
    flex: 1,
  },
  cardTitle: {
    ...theme.typography.headlineMd,
    color: theme.colors.onBackground,
    fontSize: 16,
    fontWeight: '700',
  },
  subtitleWithEdit: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  cardSubtitle: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
    fontSize: 13,
  },
  editIconBtn: {
    padding: 2,
  },
  goalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: theme.spacing.stackSm,
  },
  goalLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.stackSm,
    flex: 1,
  },
  goalIconCircle: {
    width: 36,
    height: 36,
    borderRadius: theme.rounded.full,
    backgroundColor: theme.colors.surfaceContainerLow,
    justifyContent: 'center',
    alignItems: 'center',
  },
  goalTitle: {
    ...theme.typography.labelBold,
    color: theme.colors.onBackground,
    fontSize: 14,
    flex: 1,
  },
  goalPercentage: {
    ...theme.typography.labelBold,
    color: theme.colors.tertiary,
    fontSize: 13,
  },
  goalProgressTrack: {
    height: 8,
    backgroundColor: theme.colors.surfaceContainerHigh,
    borderRadius: theme.rounded.full,
    overflow: 'hidden',
  },
  goalProgressFill: {
    height: '100%',
    backgroundColor: theme.colors.tertiary,
    borderRadius: theme.rounded.full,
  },
  sectionTitle: {
    ...theme.typography.headlineLg,
    color: theme.colors.onBackground,
    fontSize: 18,
    fontWeight: '700',
    marginTop: theme.spacing.stackMd,
    marginBottom: theme.spacing.stackMd,
  },
  historyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.surfaceContainerLowest,
    borderRadius: theme.rounded.md,
    padding: theme.spacing.stackMd,
    marginBottom: theme.spacing.stackSm,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
  },
  historyIconCircle: {
    width: 40,
    height: 40,
    borderRadius: theme.rounded.full,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: theme.spacing.stackMd,
  },
  historyIconDeposit: {
    backgroundColor: theme.colors.surfaceContainerLow,
  },
  historyIconWithdraw: {
    backgroundColor: theme.colors.errorContainer,
  },
  historyInfo: {
    flex: 1,
  },
  historyReason: {
    ...theme.typography.labelBold,
    color: theme.colors.onBackground,
    fontSize: 14,
  },
  historyDate: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
    fontSize: 12,
    marginTop: 2,
  },
  historyAmount: {
    ...theme.typography.headlineMd,
    fontSize: 15,
    fontWeight: '700',
  },
  historyAmountDeposit: {
    color: theme.colors.primary,
  },
  historyAmountWithdraw: {
    color: theme.colors.error,
  },
  emptyContainer: {
    paddingVertical: theme.spacing.stackLg,
    alignItems: 'center',
  },
  emptyText: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: theme.spacing.marginMobile,
  },
  modalBox: {
    width: '100%',
    backgroundColor: theme.colors.surfaceContainerLowest,
    borderRadius: theme.rounded.lg,
    padding: theme.spacing.stackLg,
    gap: theme.spacing.stackMd,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  modalTitle: {
    ...theme.typography.headlineMd,
    color: theme.colors.onBackground,
    fontSize: 18,
    fontWeight: '700',
  },
  modalSubtitle: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
    fontSize: 13,
  },
  modalInputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.surfaceContainerLow,
    borderRadius: theme.rounded.md,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
    height: 56,
    paddingHorizontal: theme.spacing.stackMd,
  },
  modalCurrencyPrefix: {
    ...theme.typography.labelBold,
    color: theme.colors.primaryFixedDim,
    fontSize: 16,
    marginRight: 8,
  },
  modalInputCurrency: {
    flex: 1,
    ...theme.typography.headlineLg,
    color: theme.colors.onBackground,
    fontSize: 18,
    fontWeight: '700',
    height: '100%',
  },
  modalInputText: {
    backgroundColor: theme.colors.surfaceContainerLow,
    borderRadius: theme.rounded.md,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
    height: 52,
    paddingHorizontal: theme.spacing.stackMd,
    ...theme.typography.bodyLg,
    color: theme.colors.onBackground,
    fontSize: 14,
  },
  switchModalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  switchModalLabel: {
    ...theme.typography.labelBold,
    color: theme.colors.onBackground,
    fontSize: 14,
  },
  modalPrimaryBtn: {
    flexDirection: 'row',
    gap: 6,
    height: 52,
    backgroundColor: theme.colors.primary,
    borderRadius: theme.rounded.full,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: theme.spacing.stackSm,
  },
  modalPrimaryBtnText: {
    ...theme.typography.labelBold,
    color: theme.colors.onPrimary,
    fontSize: 15,
  },
  modalHint: { color: theme.colors.onSurfaceVariant, fontSize: 12, marginTop: 4, marginBottom: 4 },
  goalAmountText: { color: theme.colors.onSurfaceVariant, fontSize: 12, marginTop: 6 },
  modalPrimaryBtnDisabled: { backgroundColor: theme.colors.surfaceContainer },
  appName: {
    ...theme.typography.headlineMd,
    color: theme.colors.primary,
    fontSize: 20,
    fontWeight: '700',
  },
});