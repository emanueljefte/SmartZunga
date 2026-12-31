import { AppAlertModal } from "@/src/components/AppAlertModal";
import { CenteredModal } from "@/src/components/CenteredModal";
import { theme } from "@/src/constants/theme";
import { usePullRefresh } from "@/src/hooks/usePullRefresh";
import Svg, { Circle } from "react-native-svg";
import { db } from "@/src/db/client";
import { SavingsRepository } from "@/src/repositories/savings.repository";
import {
  getSettingValue,
  setSettingValue,
} from "@/src/repositories/settings.repository";
import { router, useFocusEffect } from "expo-router";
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
  X,
} from "lucide-react-native";
import { useCallback, useState } from "react";
import {
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const savingsRepo = new SavingsRepository(db);

type Goal = {
  title: string;
  targetAmount: number;
  currentAmount: number;
  percentage: number;
} | null;

type Transaction = {
  id: string;
  type: "deposito" | "levantamento";
  amount: number;
  reason: string | null;
  auto: boolean;
  createdAt: Date;
};

type AlertState = {
  visible: boolean;
  title: string;
  message: string;
  type?: "info" | "success" | "warning" | "danger";
  confirmText?: string;
  cancelText?: string;
  onConfirm?: () => void;
};

const QUICK_AMOUNTS = [500, 1000, 2000, 5000];

function QuickAmounts({ onPick }: { onPick: (n: number) => void }) {
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 16 }}>
      {QUICK_AMOUNTS.map((n) => (
        <Pressable
          key={n}
          onPress={() => onPick(n)}
          style={{
            paddingHorizontal: 14,
            paddingVertical: 8,
            borderRadius: 20,
            backgroundColor: theme.colors.surfaceContainerHigh,
          }}
        >
          <Text style={{ fontWeight: "700", color: theme.colors.primary }}>
            +{n.toLocaleString("pt-AO")}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

function ProgressRing({ percent, size = 72 }: { percent: number; size?: number }) {
  const stroke = 8;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const p = Math.max(0, Math.min(100, percent));
  return (
    <View style={{ width: size, height: size, justifyContent: "center", alignItems: "center" }}>
      <Svg width={size} height={size} style={{ position: "absolute" }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={theme.colors.surfaceContainerHigh} strokeWidth={stroke} fill="none" />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={theme.colors.primary}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${(c * p) / 100} ${c}`}
          rotation={-90}
          origin={`${size / 2}, ${size / 2}`}
        />
      </Svg>
      <Text style={{ fontSize: 16, fontWeight: "800", color: theme.colors.onBackground }}>{p}%</Text>
    </View>
  );
}

export default function Poupanca() {
  const insets = useSafeAreaInsets();

  const [settings, setSettings] = useState({ percentage: 10, enabled: true });

  const [showDeposit, setShowDeposit] = useState(false);
  const [showWithdraw, setShowWithdraw] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [balance, setBalance] = useState(0);
  const [history, setHistory] = useState<Transaction[]>([]);
  const [depositAmount, setDepositAmount] = useState("");
  const [withdrawAmount, setWithdrawAmount] = useState("");
  const [withdrawReason, setWithdrawReason] = useState("");
  const [tempPercentage, setTempPercentage] = useState("10");
  const [goal, setGoal] = useState<Goal>(null);
  const [showGoalModal, setShowGoalModal] = useState(false);
  const [goalTitle, setGoalTitle] = useState("");
  const [goalAmount, setGoalAmount] = useState("");
  const [businessName, setBusinessName] = useState("SmartZunga");

  // Estado centralizado para controlo do AppAlertModal
  const [alertConfig, setAlertConfig] = useState<AlertState>({
    visible: false,
    title: "",
    message: "",
  });

  useFocusEffect(
    useCallback(() => {
      load().then((freshGoal) => {
        if (freshGoal && freshGoal.percentage >= 100) {
          checkGoalReachedNotification(freshGoal);
        }
      });
    }, []),
  );

  async function load() {
    const biz = await getSettingValue("business_name");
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
    return g;
  }

  const { refreshing, onRefresh } = usePullRefresh(async () => { await load(); });

  async function checkGoalReachedNotification(currentGoal?: Goal) {
    const activeGoal = currentGoal ?? goal;
    const alreadyNotified = await getSettingValue("goal_reached_notified");
    if (alreadyNotified === "true" || !activeGoal) return;

    showAlert({
      title: "Meta atingida! 🎉",
      message: `Já tens a meta "${activeGoal.title}" completa. A poupança automática vai continuar a acumular, mas não é mais deduzida para esta meta.`,
      type: "success",
      confirmText: "Entendido",
    });

    await setSettingValue("goal_reached_notified", "true");
  }

  function showAlert(config: Omit<AlertState, "visible">) {
    setAlertConfig({
      ...config,
      visible: true,
    });
  }

  function hideAlert() {
    setAlertConfig((prev) => ({ ...prev, visible: false }));
  }

  async function executeSaveGoal() {
    const amount = Number(goalAmount);
    await savingsRepo.setGoal(goalTitle.trim(), amount);
    await setSettingValue("goal_reached_notified", "false");
    setShowGoalModal(false);
    await load();
  }

  function handleCloseGoalModal() {
    if (goal) {
      setGoalTitle(goal.title);
      setGoalAmount(String(goal.targetAmount));
    } else {
      setGoalTitle("");
      setGoalAmount("");
    }
    setShowGoalModal(false);
  }

  async function handleSaveGoal() {
    const amount = Number(goalAmount);
    if (!goalTitle.trim() || amount <= 0) return;

    // Se existe meta e ela ainda não foi atingida/cumprida
    if (
      goal &&
      (goal.percentage < 100 || goal.currentAmount < goal.targetAmount)
    ) {
      showAlert({
        title: "Substituir Meta Existente?",
        message: `A meta anterior ("${goal.title}") ainda não foi cumprida ou o valor acumulado não foi levantado.\n\nAo guardar, o nome e o valor da meta serão sobrescritos. Desejas continuar?`,
        type: "warning",
        confirmText: "Sobrescrever",
        cancelText: "Cancelar",
        onConfirm: async () => {
          hideAlert();
          await executeSaveGoal();
        },
      });
      return;
    }

    await executeSaveGoal();
  }

  async function handleDeposit() {
    const amount = Number(depositAmount);
    if (amount <= 0) return;

    try {
      await savingsRepo.deposit(amount, "Depósito Manual");
      setDepositAmount("");
      setShowDeposit(false);
      await load();
    } catch {
      showAlert({
        title: "Erro",
        message: "Não foi possível efetuar o depósito.",
        type: "danger",
        confirmText: "Fechar",
      });
    }
  }

  async function handleWithdraw() {
    const amount = Number(withdrawAmount);
    if (amount <= 0) return;

    if (amount > balance) {
      showAlert({
        title: "Saldo insuficiente",
        message: "Não tens esse valor guardado na poupança.",
        type: "warning",
        confirmText: "Entendido",
      });
      return;
    }

    try {
      await savingsRepo.withdraw(
        amount,
        withdrawReason.trim() || "Levantamento Manual",
      );
      setWithdrawAmount("");
      setWithdrawReason("");
      setShowWithdraw(false);
      await load();
    } catch {
      showAlert({
        title: "Erro",
        message: "Não foi possível efetuar o levantamento.",
        type: "danger",
        confirmText: "Fechar",
      });
    }
  }

  async function handleSaveSettings(enabled: boolean) {
    const percentage = Number(tempPercentage) || 0;
    await savingsRepo.updateSettings(percentage, enabled);
    setSettings({ percentage, enabled });
  }

  const isDepositValid = Number(depositAmount) > 0;
  const isWithdrawValid =
    Number(withdrawAmount) > 0 && Number(withdrawAmount) <= balance;

  return (
    <View style={styles.container}>
      {/* Header com Safe Area Inset Superior */}
      <View style={[styles.header, { paddingTop: Math.max(insets.top, 16) }]}>
        <Pressable
          style={styles.backBtn}
          onPress={() => router.back()}
          hitSlop={12}
        >
          <ArrowLeft size={22} color={theme.colors.onBackground} />
        </Pressable>
        <Text style={styles.headerTitle}>Poupança</Text>
        <View style={{ width: 40 }} />
      </View>

      <FlatList
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[theme.colors.primary]} />}
        keyboardShouldPersistTaps="handled"
        data={history}
        keyExtractor={(item) => item.id}
        contentContainerStyle={[
          styles.listContent,
          { paddingBottom: Math.max(insets.bottom, 20) + 40 },
        ]}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          <>
            {/* Card Principal: Saldo da Poupança */}
            <View style={styles.balanceCard}>
              <View style={styles.balanceTitleRow}>
                <PiggyBank size={18} color={theme.colors.tertiary} />
                <Text style={styles.balanceLabel}>Saldo da Poupança</Text>
              </View>

              <Text style={styles.balanceValue}>
                {balance.toLocaleString("pt-AO")}{" "}
                <Text style={styles.balanceCurrency}>Kz</Text>
              </Text>

              <Pressable
                style={styles.primaryDepositBtn}
                onPress={() => setShowDeposit(true)}
              >
                <PlusCircle size={20} color="#fff" />
                <Text style={styles.primaryDepositBtnText}>Depositar</Text>
              </Pressable>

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

            {/* Card Poupança Automática */}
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

            {/* Card Próximo Objetivo */}
            {goal ? (
              <Pressable
                style={styles.cardSection}
                onPress={() => setShowGoalModal(true)}
              >
                <View style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
                  <ProgressRing percent={goal.percentage} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.goalTitle} numberOfLines={2}>Meta: {goal.title}</Text>
                    <Text style={styles.goalAmountText}>
                      {goal.currentAmount.toLocaleString("pt-AO")} de{" "}
                      {goal.targetAmount.toLocaleString("pt-AO")} Kz
                    </Text>
                  </View>
                </View>
              </Pressable>
            ) : (
              <Pressable
                style={styles.cardSection}
                onPress={() => setShowGoalModal(true)}
              >
                <View style={styles.goalHeader}>
                  <View style={styles.goalLeft}>
                    <View style={styles.goalIconCircle}>
                      <Flag size={20} color={theme.colors.tertiary} />
                    </View>
                    <Text style={styles.goalTitle}>
                      Definir uma meta de poupança
                    </Text>
                  </View>
                </View>
              </Pressable>
            )}

            <Text style={styles.sectionTitle}>Atividade Recente</Text>
          </>
        }
        renderItem={({ item }) => (
          <View style={styles.historyCard}>
            <View
              style={[
                styles.historyIconCircle,
                item.type === "deposito"
                  ? styles.historyIconDeposit
                  : styles.historyIconWithdraw,
              ]}
            >
              {item.type === "deposito" ? (
                <ArrowDown size={20} color={theme.colors.primary} />
              ) : (
                <ArrowUp size={20} color={theme.colors.error} />
              )}
            </View>

            <View style={styles.historyInfo}>
              <Text style={styles.historyReason}>
                {item.type === "deposito"
                  ? "Depósito Automático"
                  : "Levantamento Manual"}
              </Text>
              <Text style={styles.historyDate}>
                {item.reason ??
                  new Date(item.createdAt).toLocaleDateString("pt-AO", {
                    day: "2-digit",
                    month: "short",
                  })}
              </Text>
            </View>

            <Text
              style={[
                styles.historyAmount,
                item.type === "deposito"
                  ? styles.historyAmountDeposit
                  : styles.historyAmountWithdraw,
              ]}
            >
              {item.type === "deposito" ? "+ " : "- "}
              {item.amount.toLocaleString("pt-AO")} Kz
            </Text>
          </View>
        )}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Text style={styles.emptyText}>
              Ainda sem movimentos na poupança
            </Text>
          </View>
        }
      />

      {/* Modal: Depositar */}
      <CenteredModal
        visible={showDeposit}
        onClose={() => {
          setShowDeposit(false);
        }}
      >
        <View style={styles.modalHeader}>
          <Text style={styles.modalTitle}>Depositar na Poupança</Text>
          <Pressable onPress={() => setShowDeposit(false)} hitSlop={10}>
            <X size={20} color={theme.colors.onSurfaceVariant} />
          </Pressable>
        </View>

        <QuickAmounts onPick={(n) => setDepositAmount(String((Number(depositAmount) || 0) + n))} />
        <View style={styles.modalInputWrapper}>
          <Text style={styles.modalCurrencyPrefix}>Kz</Text>
          <TextInput
            style={styles.modalInputCurrency}
            placeholder="0"
            placeholderTextColor={theme.colors.placeholder}
            keyboardType="numeric"
            value={depositAmount}
            onChangeText={setDepositAmount}
            autoFocus
          />
        </View>

        <Pressable
          style={[
            styles.modalPrimaryBtn,
            !isDepositValid && styles.modalPrimaryBtnDisabled,
          ]}
          onPress={handleDeposit}
          disabled={!isDepositValid}
        >
          <Text style={styles.modalPrimaryBtnText}>Confirmar Depósito</Text>
        </Pressable>
      </CenteredModal>

      {/* Modal: Levantamento */}
      <CenteredModal
        visible={showWithdraw}
        onClose={() => {
          setShowWithdraw(false);
        }}
      >
        <View style={styles.modalHeader}>
          <Text style={styles.modalTitle}>Levantar da Poupança</Text>
          <Pressable onPress={() => setShowWithdraw(false)} hitSlop={10}>
            <X size={20} color={theme.colors.onSurfaceVariant} />
          </Pressable>
        </View>
        <Text style={styles.modalSubtitle}>
          Disponível: {balance.toLocaleString("pt-AO")} Kz
        </Text>
        <Text style={styles.modalHint}>
          Isto não move dinheiro — apenas regista que decidiste usar este valor
          que tinhas reservado.
        </Text>
        <View style={styles.modalInputWrapper}>
          <Text style={styles.modalCurrencyPrefix}>Kz</Text>
          <TextInput
            style={styles.modalInputCurrency}
            placeholder="0"
            placeholderTextColor={theme.colors.placeholder}
            keyboardType="numeric"
            value={withdrawAmount}
            onChangeText={setWithdrawAmount}
          />
        </View>

        <TextInput
          style={styles.modalInputText}
          placeholder="Motivo (ex: emergência, remédio)"
          placeholderTextColor={theme.colors.placeholder}
          value={withdrawReason}
          onChangeText={setWithdrawReason}
        />

        <Pressable
          style={[
            styles.modalPrimaryBtn,
            !isWithdrawValid && styles.modalPrimaryBtnDisabled,
          ]}
          onPress={handleWithdraw}
          disabled={!isWithdrawValid}
        >
          <Text style={styles.modalPrimaryBtnText}>Confirmar Levantamento</Text>
        </Pressable>
      </CenteredModal>

      {/* Modal: Definições da Poupança */}
      <CenteredModal
        visible={showSettings}
        onClose={() => {
          setShowSettings(false);
        }}
      >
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
            onValueChange={(val) =>
              setSettings((prev) => ({ ...prev, enabled: val }))
            }
            trackColor={{
              false: theme.colors.surfaceContainerHigh,
              true: theme.colors.primary,
            }}
            thumbColor={theme.colors.onPrimary}
          />
        </View>

        <Text style={styles.modalSubtitle}>
          Percentagem a reter de cada venda (%)
        </Text>

        <TextInput
          style={styles.modalInputText}
          keyboardType="numeric"
          value={tempPercentage}
          onChangeText={setTempPercentage}
        />

        <Pressable
          style={styles.modalPrimaryBtn}
          onPress={async () => {
            await handleSaveSettings(settings.enabled);
            setShowSettings(false);
          }}
        >
          <Text style={styles.modalPrimaryBtnText}>Guardar Alterações</Text>
        </Pressable>
      </CenteredModal>

      {/* Modal: Definição/Edição de Meta */}
      <CenteredModal
        visible={showGoalModal}
        onClose={() => {
          handleCloseGoalModal();
        }}
      >
        <View style={styles.modalHeader}>
          <Text style={styles.modalTitle}>Meta de Poupança</Text>
          {/* Chamar handleCloseGoalModal ao em vez de apenas setShowGoalModal(false) */}
          <Pressable onPress={handleCloseGoalModal} hitSlop={10}>
            <X size={20} color={theme.colors.onSurfaceVariant} />
          </Pressable>
        </View>

        <Text style={styles.modalSubtitle}>O que estás a poupar para?</Text>
        <TextInput
          style={styles.modalInputText}
          placeholder="Ex: Nova Bolsa, Telefone"
          placeholderTextColor={theme.colors.placeholder}
          value={goalTitle}
          onChangeText={setGoalTitle}
        />

        <Text style={styles.modalSubtitle}>Quanto custa? (Kz)</Text>
        <View style={styles.modalInputWrapper}>
          <Text style={styles.modalCurrencyPrefix}>Kz</Text>
          <TextInput
            style={styles.modalInputCurrency}
            placeholder="0"
            placeholderTextColor={theme.colors.placeholder}
            keyboardType="numeric"
            value={goalAmount}
            onChangeText={(text) => {
              // Remove estritamente tudo o que não for número
              const cleanDigits = text.replace(/\D/g, "");
              setGoalAmount(cleanDigits);
            }}
          />
        </View>

        <Pressable
          style={[
            styles.modalPrimaryBtn,
            (!goalTitle.trim() || Number(goalAmount) <= 0) &&
              styles.modalPrimaryBtnDisabled,
          ]}
          onPress={handleSaveGoal}
          disabled={!goalTitle.trim() || Number(goalAmount) <= 0}
        >
          <Check size={18} color={theme.colors.onPrimary} />
          <Text style={styles.modalPrimaryBtnText}>Guardar Meta</Text>
        </Pressable>
      </CenteredModal>

      {/* AppAlertModal Personalizado */}
      <AppAlertModal
        visible={alertConfig.visible}
        title={alertConfig.title}
        message={alertConfig.message}
        type={alertConfig.type}
        confirmText={alertConfig.confirmText}
        cancelText={alertConfig.cancelText}
        onConfirm={alertConfig.onConfirm ?? hideAlert}
        onCancel={hideAlert}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: theme.spacing.marginMobile,
    paddingBottom: theme.spacing.stackMd,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.surfaceContainer,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: theme.rounded.full,
    backgroundColor: theme.colors.surfaceContainerLow,
    justifyContent: "center",
    alignItems: "center",
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: theme.colors.onBackground,
    letterSpacing: -0.3,
  },
  listContent: {
    paddingHorizontal: theme.spacing.marginMobile,
    paddingTop: theme.spacing.stackLg,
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
    flexDirection: "row",
    alignItems: "center",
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
    fontWeight: "800",
    marginBottom: theme.spacing.stackLg,
  },
  balanceCurrency: {
    fontSize: 22,
    fontWeight: "600",
  },
  primaryDepositBtn: {
    height: 52,
    backgroundColor: theme.colors.primary,
    borderRadius: theme.rounded.full,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
    marginBottom: theme.spacing.stackSm,
  },
  primaryDepositBtnText: {
    ...theme.typography.mobileAction,
    color: "#fff",
    fontSize: 16,
    fontWeight: "700",
  },
  secondaryWithdrawBtn: {
    height: 48,
    backgroundColor: theme.colors.surfaceContainerLow,
    borderRadius: theme.rounded.full,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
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
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  autoSavingsLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing.stackMd,
    flex: 1,
  },
  iconCircle: {
    width: 44,
    height: 44,
    borderRadius: theme.rounded.full,
    backgroundColor: theme.colors.surfaceContainerLow,
    justifyContent: "center",
    alignItems: "center",
  },
  autoSavingsTextGroup: {
    flex: 1,
  },
  cardTitle: {
    ...theme.typography.headlineMd,
    color: theme.colors.onBackground,
    fontSize: 16,
    fontWeight: "700",
  },
  subtitleWithEdit: {
    flexDirection: "row",
    alignItems: "center",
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
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: theme.spacing.stackSm,
  },
  goalLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing.stackSm,
    flex: 1,
  },
  goalIconCircle: {
    width: 36,
    height: 36,
    borderRadius: theme.rounded.full,
    backgroundColor: theme.colors.surfaceContainerLow,
    justifyContent: "center",
    alignItems: "center",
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
    overflow: "hidden",
  },
  goalProgressFill: {
    height: "100%",
    backgroundColor: theme.colors.tertiary,
    borderRadius: theme.rounded.full,
  },
  sectionTitle: {
    ...theme.typography.headlineLg,
    color: theme.colors.onBackground,
    fontSize: 18,
    fontWeight: "700",
    marginTop: theme.spacing.stackMd,
    marginBottom: theme.spacing.stackMd,
  },
  historyCard: {
    flexDirection: "row",
    alignItems: "center",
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
    justifyContent: "center",
    alignItems: "center",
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
    fontWeight: "700",
  },
  historyAmountDeposit: {
    color: theme.colors.primary,
  },
  historyAmountWithdraw: {
    color: theme.colors.error,
  },
  emptyContainer: {
    paddingVertical: theme.spacing.stackLg,
    alignItems: "center",
  },
  emptyText: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.6)",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: theme.spacing.marginMobile,
  },
  modalBox: {
    width: "100%",
    backgroundColor: theme.colors.surfaceContainerLowest,
    borderRadius: theme.rounded.lg,
    padding: theme.spacing.stackLg,
    gap: theme.spacing.stackMd,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  modalTitle: {
    ...theme.typography.headlineMd,
    color: theme.colors.onBackground,
    fontSize: 18,
    fontWeight: "700",
  },
  modalSubtitle: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
    fontSize: 13,
  },
  modalInputWrapper: {
    flexDirection: "row",
    alignItems: "center",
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
    fontWeight: "700",
    height: "100%",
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
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  switchModalLabel: {
    ...theme.typography.labelBold,
    color: theme.colors.onBackground,
    fontSize: 14,
  },
  modalPrimaryBtn: {
    flexDirection: "row",
    gap: 6,
    height: 52,
    backgroundColor: theme.colors.primary,
    borderRadius: theme.rounded.full,
    justifyContent: "center",
    alignItems: "center",
    marginTop: theme.spacing.stackSm,
  },
  modalPrimaryBtnText: {
    ...theme.typography.labelBold,
    color: theme.colors.onPrimary,
    fontSize: 15,
  },
  modalHint: {
    color: theme.colors.onSurfaceVariant,
    fontSize: 12,
    marginTop: 4,
    marginBottom: 4,
  },
  goalAmountText: {
    color: theme.colors.onSurfaceVariant,
    fontSize: 12,
    marginTop: 6,
  },
  modalPrimaryBtnDisabled: {
    backgroundColor: theme.colors.surfaceContainerHigh,
  },
});
