import { DismissKeyboardView } from "@/src/components/DismissKeyboardView";
import { theme } from "@/src/constants/theme";
import { db } from "@/src/db/client";
import { KixikilaRepository } from "@/src/repositories/kixikila.repository";
import { getSettingValue } from "@/src/repositories/settings.repository";
import { router } from "expo-router";
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  ChevronDown,
  ChevronUp,
  PiggyBank,
  Plus,
  User,
  Users,
  X,
} from "lucide-react-native";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const kixikilaRepo = new KixikilaRepository(db);

type MemberDraft = { name: string; isMe: boolean };

export default function NovaKixikila() {
  const insets = useSafeAreaInsets();

  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [frequency, setFrequency] = useState<"semanal" | "mensal">("mensal");
  const [members, setMembers] = useState<MemberDraft[]>([
    { name: "", isMe: true },
    { name: "", isMe: false },
  ]);
  const [saving, setSaving] = useState(false);

  const canSave =
    name.trim().length > 0 &&
    Number(amount) > 0 &&
    members.filter((m) => m.name.trim()).length >= 2;

  useEffect(() => {
    getSettingValue("owner_name").then((ownerName) => {
      if (ownerName) {
        setMembers((prev) =>
          prev.map((m) => (m.isMe ? { ...m, name: ownerName } : m)),
        );
      }
    });
  }, []);

  function addMember() {
    setMembers((prev) => [...prev, { name: "", isMe: false }]);
  }

  function updateMemberName(index: number, value: string) {
    setMembers((prev) =>
      prev.map((m, i) => (i === index ? { ...m, name: value } : m)),
    );
  }

  function moveMember(index: number, direction: "up" | "down") {
    setMembers((prev) => {
      const newIndex = direction === "up" ? index - 1 : index + 1;
      if (newIndex < 0 || newIndex >= prev.length) return prev;

      const copy = [...prev];
      [copy[index], copy[newIndex]] = [copy[newIndex], copy[index]];
      return copy;
    });
  }

  function removeMember(index: number) {
    setMembers((prev) => prev.filter((_, i) => i !== index));
  }

  async function handleSave() {
    if (!canSave || saving) return;
    setSaving(true);

    try {
      const groupId = await kixikilaRepo.createGroup({
        name: name.trim(),
        contributionAmount: Number(amount),
        frequency,
        members: members
          .filter((m) => m.name.trim())
          .map((m) => ({ name: m.name.trim(), isMe: m.isMe })),
      });
      router.replace(`/(tabs)/mais/kixikila/${groupId}`);
    } catch {
      Alert.alert("Erro", "Não foi possível criar a kixikila.");
      setSaving(false);
    }
  }

  return (
    <DismissKeyboardView>
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        {/* 1. Header do Ecrã */}
        <View style={[styles.header, { paddingTop: Math.max(insets.top, 16) }]}>
          <Pressable
            style={({ pressed }) => [
              styles.backBtn,
              pressed && styles.btnPressed,
            ]}
            onPress={() => router.back()}
            hitSlop={12}
          >
            <ArrowLeft size={22} color={theme.colors.onBackground} />
          </Pressable>
          <Text style={styles.headerTitle}>Nova Kixikila</Text>
          <View style={{ width: 40 }} />
        </View>

        <ScrollView
          contentContainerStyle={[
            styles.content,
            { paddingBottom: Math.max(insets.bottom, 20) + 100 },
          ]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
        >
          {/* Banner Informativo */}
          <View style={styles.infoBanner}>
            <PiggyBank size={24} color={theme.colors.primary} />
            <Text style={styles.infoBannerText}>
              Defina o grupo, valor da quota e a ordem de rotação para cada
              participante.
            </Text>
          </View>

          {/* 2. Seção: Informações Básicas */}
          <View style={styles.formSection}>
            <Text style={styles.sectionHeaderTitle}>DADOS DA KIXIKILA</Text>

            {/* Input: Nome do Grupo */}
            <View style={styles.inputGroup}>
              <Text style={styles.label}>Nome do grupo</Text>
              <View style={styles.inputWrapper}>
                <Users
                  size={20}
                  color={theme.colors.outline}
                  style={styles.inputIcon}
                />
                <TextInput
                  style={styles.input}
                  placeholder="Ex: Kixikila das Vizinhas"
                  placeholderTextColor={theme.colors.placeholder}
                  value={name}
                  onChangeText={setName}
                />
              </View>
            </View>

            {/* Input: Valor da Quota (Estreitamente Numérico) */}
            <View style={styles.inputGroup}>
              <Text style={styles.label}>Valor da quota individual</Text>
              <View style={styles.inputWrapper}>
                <Text style={styles.currencyPrefix}>Kz</Text>
                <TextInput
                  style={styles.inputCurrency}
                  placeholder="0"
                  placeholderTextColor={theme.colors.placeholder}
                  keyboardType="numeric"
                  value={amount}
                  onChangeText={(text) => {
                    const cleanAmount = text.replace(/\D/g, "");
                    setAmount(cleanAmount);
                  }}
                />
              </View>
            </View>

            {/* Input: Frequência */}
            <View style={styles.inputGroup}>
              <Text style={styles.label}>Frequência das contribuições</Text>
              <View style={styles.freqRow}>
                <Pressable
                  style={({ pressed }) => [
                    styles.freqChip,
                    frequency === "semanal" && styles.freqChipActive,
                    pressed && styles.btnPressedOpacity,
                  ]}
                  onPress={() => setFrequency("semanal")}
                >
                  <Calendar
                    size={16}
                    color={
                      frequency === "semanal"
                        ? theme.colors.onPrimary
                        : theme.colors.onSurfaceVariant
                    }
                  />
                  <Text
                    style={[
                      styles.freqChipText,
                      frequency === "semanal" && styles.freqChipTextActive,
                    ]}
                  >
                    Semanal
                  </Text>
                </Pressable>

                <Pressable
                  style={({ pressed }) => [
                    styles.freqChip,
                    frequency === "mensal" && styles.freqChipActive,
                    pressed && styles.btnPressedOpacity,
                  ]}
                  onPress={() => setFrequency("mensal")}
                >
                  <Calendar
                    size={16}
                    color={
                      frequency === "mensal"
                        ? theme.colors.onPrimary
                        : theme.colors.onSurfaceVariant
                    }
                  />
                  <Text
                    style={[
                      styles.freqChipText,
                      frequency === "mensal" && styles.freqChipTextActive,
                    ]}
                  >
                    Mensal
                  </Text>
                </Pressable>
              </View>
            </View>
          </View>

          {/* 3. Seção: Participantes e Ordem */}
          <View style={styles.formSection}>
            <View style={styles.membersSectionHeader}>
              <Text style={styles.sectionHeaderTitle}>QUEM PARTICIPA</Text>
              <Text style={styles.membersCounter}>
                {members.filter((m) => m.name.trim()).length} Pessoas
              </Text>
            </View>

            <Text style={styles.fieldHint}>
              Usa as setas para decidir quem recebe primeiro — podes mudar a
              qualquer altura antes de criar.
            </Text>

            <View style={styles.membersList}>
              {members.map((member, index) => (
                <View key={index} style={styles.memberCard}>
                  <View style={styles.orderControls}>
                    <Pressable
                      onPress={() => moveMember(index, "up")}
                      disabled={index === 0}
                      hitSlop={8}
                      style={({ pressed }) => [
                        styles.orderArrow,
                        pressed && index !== 0 && styles.btnPressedOpacity,
                      ]}
                    >
                      <ChevronUp
                        size={16}
                        color={
                          index === 0
                            ? theme.colors.outline
                            : theme.colors.primary
                        }
                      />
                    </Pressable>
                    <View style={styles.orderBadge}>
                      <Text style={styles.orderBadgeText}>{index + 1}º</Text>
                    </View>
                    <Pressable
                      onPress={() => moveMember(index, "down")}
                      disabled={index === members.length - 1}
                      hitSlop={8}
                      style={({ pressed }) => [
                        styles.orderArrow,
                        pressed &&
                          index !== members.length - 1 &&
                          styles.btnPressedOpacity,
                      ]}
                    >
                      <ChevronDown
                        size={16}
                        color={
                          index === members.length - 1
                            ? theme.colors.outline
                            : theme.colors.primary
                        }
                      />
                    </Pressable>
                  </View>

                  <View style={styles.memberInputWrapper}>
                    <User
                      size={18}
                      color={theme.colors.outline}
                      style={{ marginRight: 8 }}
                    />
                    <TextInput
                      style={styles.memberInput}
                      placeholder={
                        member.isMe ? "O teu nome" : "Nome do participante"
                      }
                      placeholderTextColor={theme.colors.placeholder}
                      value={member.name}
                      onChangeText={(v) => updateMemberName(index, v)}
                    />
                    {member.isMe && (
                      <View style={styles.meTag}>
                        <Text style={styles.meTagText}>TU</Text>
                      </View>
                    )}
                  </View>

                  {!member.isMe && members.length > 2 && (
                    <Pressable
                      style={({ pressed }) => [
                        styles.removeBtn,
                        pressed && styles.btnPressedOpacity,
                      ]}
                      onPress={() => removeMember(index)}
                      hitSlop={10}
                    >
                      <X size={18} color={theme.colors.error} />
                    </Pressable>
                  )}
                </View>
              ))}
            </View>

            <Pressable
              style={({ pressed }) => [
                styles.addMemberBtn,
                pressed && styles.cardPressed,
              ]}
              onPress={addMember}
            >
              <Plus size={18} color={theme.colors.primary} />
              <Text style={styles.addMemberBtnText}>
                Adicionar Novo Participante
              </Text>
            </Pressable>
          </View>
        </ScrollView>

        {/* 4. Rodapé Fixo com Botão de Ação (Acessível e Visível com o Teclado) */}
        <View style={[styles.footer]}>
          <Pressable
            style={({ pressed }) => [
              styles.saveBtn,
              !canSave && styles.saveBtnDisabled,
              pressed && canSave && !saving && styles.btnPressedOpacity,
            ]}
            onPress={handleSave}
            disabled={!canSave || saving}
          >
            {saving ? (
              <ActivityIndicator color={theme.colors.onPrimary} />
            ) : (
              <>
                <Text style={styles.saveBtnText}>Criar Kixikila</Text>
                <ArrowRight size={20} color={theme.colors.onPrimary} />
              </>
            )}
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </DismissKeyboardView>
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
  btnPressed: {
    backgroundColor: theme.colors.surfaceContainerHigh,
  },
  btnPressedOpacity: {
    opacity: 0.85,
  },
  cardPressed: {
    backgroundColor: theme.colors.surfaceContainerHigh,
  },
  headerTitle: {
    ...theme.typography.headlineLg,
    color: theme.colors.onBackground,
    fontSize: 20,
    fontWeight: "700",
  },
  content: {
    paddingHorizontal: theme.spacing.marginMobile,
    paddingTop: theme.spacing.stackLg,
  },
  infoBanner: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: theme.colors.surfaceContainerLow,
    borderRadius: theme.rounded.md,
    padding: theme.spacing.stackMd,
    marginBottom: theme.spacing.stackLg,
    gap: theme.spacing.stackMd,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
  },
  infoBannerText: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
    fontSize: 13,
    flex: 1,
  },
  formSection: {
    marginBottom: theme.spacing.stackLg,
    gap: theme.spacing.stackMd,
  },
  sectionHeaderTitle: {
    ...theme.typography.labelBold,
    color: theme.colors.primary,
    fontSize: 12,
    letterSpacing: 0.8,
  },
  inputGroup: {
    gap: theme.spacing.stackSm,
  },
  label: {
    ...theme.typography.labelBold,
    color: theme.colors.onBackground,
    fontSize: 13,
  },
  inputWrapper: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: theme.colors.surfaceContainerLowest,
    borderRadius: theme.rounded.md,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
    height: 56,
    paddingHorizontal: theme.spacing.stackMd,
  },
  inputIcon: {
    marginRight: theme.spacing.stackSm,
  },
  currencyPrefix: {
    ...theme.typography.labelBold,
    color: theme.colors.primary,
    fontSize: 16,
    marginRight: theme.spacing.stackSm,
  },
  input: {
    flex: 1,
    ...theme.typography.bodyLg,
    color: theme.colors.onBackground,
    fontSize: 15,
    height: "100%",
  },
  inputCurrency: {
    flex: 1,
    ...theme.typography.headlineLg,
    color: theme.colors.onBackground,
    fontSize: 18,
    fontWeight: "700",
    height: "100%",
  },
  freqRow: {
    flexDirection: "row",
    gap: theme.spacing.stackMd,
  },
  freqChip: {
    flex: 1,
    height: 48,
    borderRadius: theme.rounded.full,
    backgroundColor: theme.colors.surfaceContainerLowest,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
  },
  freqChipActive: {
    backgroundColor: theme.colors.primary,
    borderColor: theme.colors.primary,
  },
  freqChipText: {
    ...theme.typography.labelBold,
    color: theme.colors.onSurfaceVariant,
    fontSize: 14,
  },
  freqChipTextActive: {
    color: theme.colors.onPrimary,
  },
  membersSectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  membersCounter: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
    fontSize: 12,
  },
  fieldHint: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
    fontSize: 13,
    marginTop: -4,
  },
  membersList: {
    gap: theme.spacing.stackSm,
  },
  memberCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing.stackSm,
  },
  orderControls: {
    alignItems: "center",
    gap: 2,
  },
  orderArrow: {
    width: 24,
    height: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  orderBadge: {
    width: 36,
    height: 36,
    borderRadius: theme.rounded.full,
    backgroundColor: theme.colors.surfaceContainerLow,
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
  },
  orderBadgeText: {
    ...theme.typography.labelBold,
    color: theme.colors.primary,
    fontSize: 13,
  },
  memberInputWrapper: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: theme.colors.surfaceContainerLowest,
    borderRadius: theme.rounded.md,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
    height: 52,
    paddingHorizontal: theme.spacing.stackMd,
  },
  memberInput: {
    flex: 1,
    ...theme.typography.bodyLg,
    color: theme.colors.onBackground,
    fontSize: 14,
    height: "100%",
  },
  meTag: {
    backgroundColor: theme.colors.surfaceContainerHigh,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: theme.rounded.full,
    marginLeft: 6,
  },
  meTagText: {
    ...theme.typography.labelBold,
    color: theme.colors.primary,
    fontSize: 10,
  },
  removeBtn: {
    width: 40,
    height: 40,
    justifyContent: "center",
    alignItems: "center",
  },
  addMemberBtn: {
    height: 52,
    borderRadius: theme.rounded.md,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: theme.colors.outlineVariant,
    backgroundColor: theme.colors.surfaceContainerLow,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
    marginTop: theme.spacing.stackSm,
  },
  addMemberBtnText: {
    ...theme.typography.labelBold,
    color: theme.colors.primary,
    fontSize: 14,
  },
  footer: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: theme.colors.surfaceContainerLowest,
    paddingHorizontal: theme.spacing.marginMobile,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: theme.colors.outlineVariant,
    elevation: 8,
  },
  saveBtn: {
    height: 56,
    backgroundColor: theme.colors.primary,
    borderRadius: theme.rounded.full,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
  },
  saveBtnDisabled: {
    opacity: 0.5,
  },
  saveBtnText: {
    ...theme.typography.mobileAction,
    color: theme.colors.onPrimary,
    fontSize: 16,
    fontWeight: "700",
  },
});
