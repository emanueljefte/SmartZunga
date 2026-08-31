import { theme } from '@/src/constants/theme';
import { db } from '@/src/db/client';
import { KixikilaRepository } from '@/src/repositories/kixikila.repository';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import {
  ArrowLeft,
  Banknote,
  CheckCircle2,
  Clock,
  Gift,
  Pencil,
  Star,
  Trash2,
  Users
} from 'lucide-react-native';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator, Alert, FlatList,
  Image,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View
} from 'react-native';

const kixikilaRepo = new KixikilaRepository(db);

type Member = {
  id: string;
  name: string;
  isMe: boolean;
  turnOrder: number;
  photoUri?: string | null;
};

type Contribution = {
  id: string;
  memberId: string;
  paid: boolean;
};

export default function KixikilaDetalhe() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [group, setGroup] = useState<any>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [currentRound, setCurrentRound] = useState<any>(null);
  const [contributions, setContributions] = useState<Contribution[]>([]);
  const [confirmingMember, setConfirmingMember] = useState<{
    contribution: Contribution;
    member: Member;
  } | null>(null);
  const [confirmingPayout, setConfirmingPayout] = useState(false);
  const [loading, setLoading] = useState(true);
  const [canEdit, setCanEdit] = useState(true);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [id])
  );

  async function load() {
    setLoading(true);
    const detail = await kixikilaRepo.getGroupDetail(id);
    const editable = await kixikilaRepo.canEditStructure(id);
    setGroup(detail.group);
    setMembers(detail.members);
    setCurrentRound(detail.currentRound);
    setContributions(detail.contributions);
    setCanEdit(editable);
    setLoading(false);
  }

  function handleDelete() {
    if (canEdit) {
      Alert.alert('Eliminar Kixikila', 'Esta kixikila ainda não teve contribuições registadas. Queres eliminá-la?', [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Eliminar',
          style: 'destructive',
          onPress: async () => {
            await kixikilaRepo.deleteGroupPermanently(id);
            router.back();
          },
        },
      ]);
    } else {
      Alert.alert('Arquivar Kixikila', 'Esta kixikila já tem histórico de contribuições, por isso não pode ser eliminada — mas podes arquivá-la para deixar de aparecer na lista.', [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Arquivar',
          style: 'destructive',
          onPress: async () => {
            await kixikilaRepo.archiveGroup(id);
            router.back();
          },
        },
      ]);
    }
  }

  async function confirmPayment() {
    if (!confirmingMember) return;
    const { contribution, member } = confirmingMember;

    if (member.isMe) {
      // Ela paga a própria quota — regista gasto automaticamente, sem perguntar
      await kixikilaRepo.payMyContribution(contribution.id, group.name, group.contributionAmount);
    } else {
      // Outro membro pagou — só confirma no checklist, nunca mexe no caixa dela
      await kixikilaRepo.markContributionPaid(contribution.id);
    }
    setConfirmingMember(null);
    load();
  }

  async function confirmPayout(logAsCash: boolean) {
    const totalPayout = group.contributionAmount * members.length;
    await kixikilaRepo.registerPayoutReceived(totalPayout, logAsCash);
    await kixikilaRepo.closeRoundAndAdvance(id);
    setConfirmingPayout(false);
    load();
  }

  function getDaysUntil(date: Date): number {
    const diff = date.getTime() - Date.now();
    return Math.ceil(diff / (1000 * 60 * 60 * 24));
  }

  if (loading || !group || !currentRound) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={theme.colors.primaryFixedDim} />
      </View>
    );
  }

  const totalRounds = members.length;
  const daysLeft = getDaysUntil(currentRound.dueDate);
  const receiver = members.find((m) => m.id === currentRound.receiverMemberId);
  const allPaid = contributions.every((c) => c.paid);
  const totalPayout = group.contributionAmount * members.length;
  const myContribution = contributions.find(
    (c) => members.find((m) => m.id === c.memberId)?.isMe
  );
  const currentRoundInCycle = ((currentRound.roundNumber - 1) % totalRounds) + 1;

  return (
    <View style={styles.container}>
      {/* 1. Header do Ecrã */}
      <View style={styles.header}>
        <Pressable style={styles.backBtn} onPress={() => router.back()} hitSlop={12}>
          <ArrowLeft size={22} color={theme.colors.onBackground} />
        </Pressable>
        <Text style={styles.headerTitle} numberOfLines={1}>
          {group.name}
        </Text>
        <View style={styles.headerActions}>
          <Pressable onPress={() => router.push(`/(tabs)/mais/kixikila/editar?id=${id}`)} hitSlop={10}>
            <Pencil size={18} color={theme.colors.primary} />
          </Pressable>
          <Pressable onPress={handleDelete} hitSlop={10}>
            <Trash2 size={18} color={theme.colors.error} />
          </Pressable>
        </View>
      </View>

      <FlatList
        keyboardShouldPersistTaps="handled"
        data={contributions}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          <>
            {/* 2. Card Principal - Kixikila Ativa */}
            <View style={styles.mainCard}>
              <View style={styles.cardTopRow}>
                <Text style={styles.badgeLabel}>KIXIKILA ATIVA</Text>
                <View style={styles.membersCountBadge}>
                  <Users size={14} color={theme.colors.onSurfaceVariant} />
                  <Text style={styles.membersCountText}>
                    {members.length}/{members.length}
                  </Text>
                </View>
              </View>

              <Text style={styles.groupTitle}>{group.name}</Text>

              {/* Barra de Progresso do Ciclo */}
              <View style={styles.progressRow}>
                <View style={styles.progressTrack}>
                  <View
                    style={[
                      styles.progressFill,
                      { width: `${(currentRoundInCycle / totalRounds) * 100}%` },
                    ]}
                  />
                </View>
                <Text style={styles.cycleText}>
                  Volta {currentRoundInCycle} de {totalRounds}
                </Text>
              </View>

              <View style={styles.divider} />

              <Text style={styles.amountLabel}>Valor da contribuição</Text>
              <Text style={styles.amountValue}>
                {group.contributionAmount.toLocaleString('pt-AO')}{' '}
                <Text style={styles.amountUnit}>Kz / {group.frequency}</Text>
              </Text>
            </View>

            {/* 3. Card do Próximo a Receber */}
            <View style={styles.receiverCard}>
              <View style={styles.receiverAvatarBadge}>
                <Star size={22} color="#fff" fill="#fff" />
              </View>

              <View style={styles.receiverInfo}>
                <Text style={styles.receiverSubtext}>
                  Próxima a receber — {daysLeft <= 0 ? 'hoje' : daysLeft === 1 ? 'amanhã' : `em ${daysLeft} dias`}
                </Text>
                <Text style={styles.receiverName}>
                  {receiver?.isMe ? 'Tu' : receiver?.name}
                </Text>
              </View>

              <View style={styles.receiverAmountBox}>
                <Text style={styles.receiverAmountLabel}>Valor</Text>
                <Text style={styles.receiverAmountValue}>
                  {totalPayout.toLocaleString('pt-AO')}
                  <Text style={styles.receiverAmountKz}>Kz</Text>
                </Text>
              </View>
            </View>

            {/* 4. Título da Seção dos Pagamentos */}
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Quem já Pagou</Text>
              <Text style={styles.sectionSubtext}>Esta semana</Text>
            </View>
          </>
        }
        renderItem={({ item }) => {
          const member = members.find((m) => m.id === item.memberId);
          if (!member) return null;

          const isCurrentReceiver = member.id === currentRound.receiverMemberId;

          return (
            <Pressable
              style={[
                styles.memberCard,
                isCurrentReceiver && styles.memberCardHighlight,
              ]}
              disabled={item.paid}
              onPress={() => setConfirmingMember({ contribution: item, member })}
            >
              <View style={styles.memberLeft}>
                {member.photoUri ? (
                  <Image source={{ uri: member.photoUri }} style={styles.avatarImage} />
                ) : (
                  <View style={styles.avatarPlaceholder}>
                    <Text style={styles.avatarLetter}>
                      {member.name.charAt(0).toUpperCase()}
                    </Text>
                  </View>
                )}

                <View>
                  <Text style={styles.memberName}>
                    {member.isMe ? `${member.name} (Tu)` : member.name}
                  </Text>
                  <Text style={styles.memberCycleMeta}>
                    {isCurrentReceiver
                      ? `A receber (Ciclo ${currentRound.roundNumber})`
                      : item.paid
                        ? `Recebido Ciclo ${member.turnOrder}`
                        : `Aguardando pagamento`}
                  </Text>
                </View>
              </View>

              {item.paid ? (
                <View style={styles.paidCircle}>
                  <CheckCircle2 size={20} color={theme.colors.primaryFixedDim} />
                </View>
              ) : (
                <Clock size={20} color={theme.colors.outline} />
              )}
            </Pressable>
          );
        }}
        ListFooterComponent={
          <>
            {/* 5. Ação de Contribuir / Entregar Kixikila */}
            {myContribution && !myContribution.paid && (
              <Pressable
                style={styles.actionBtn}
                onPress={() => {
                  const myMember = members.find((m) => m.isMe);
                  if (myMember) {
                    setConfirmingMember({
                      contribution: myContribution,
                      member: myMember,
                    });
                  }
                }}
              >
                <Banknote size={22} color="#fff" />
                <Text style={styles.actionBtnText}>
                  Contribuir {group.contributionAmount.toLocaleString('pt-AO')} Kz
                </Text>
              </Pressable>
            )}

            {allPaid && receiver?.isMe && (
              <Pressable style={styles.payoutBtn} onPress={() => setConfirmingPayout(true)}>
                <Gift size={20} color={theme.colors.onPrimary} />
                <Text style={styles.payoutBtnText}>Recebi a minha Kixikila</Text>
              </Pressable>
            )}

            {allPaid && !receiver?.isMe && (
              <Pressable style={styles.payoutBtn} onPress={() => confirmPayout(false)}>
                <Text style={styles.payoutBtnText}>Entregar e Avançar Ronda</Text>
              </Pressable>
            )}
          </>
        }
      />

      {/* Modal: Confirmar Contribuição Individual */}

      <Modal visible={!!confirmingMember} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            {confirmingMember?.member.isMe ? (
              <>
                <Text style={styles.modalTitle}>Pagar a tua quota</Text>
                <Text style={styles.modalSubtitle}>
                  Isto regista {group.contributionAmount.toLocaleString('pt-AO')} Kz como gasto — dinheiro que estás a entregar ao grupo.
                </Text>
                <Pressable style={styles.modalOptionBtn} onPress={confirmPayment}>
                  <Text style={styles.modalOptionText}>Confirmar Pagamento</Text>
                </Pressable>
              </>
            ) : (
              <>
                <Text style={styles.modalTitle}>{confirmingMember?.member.name} entregou a quota</Text>
                <Text style={styles.modalSubtitle}>
                  Isto só confirma na lista — o dinheiro dos outros não conta como teu, mesmo que passe pela tua mão até à entrega.
                </Text>
                <Pressable style={styles.modalOptionBtn} onPress={confirmPayment}>
                  <Text style={styles.modalOptionText}>Confirmar que Pagou</Text>
                </Pressable>
              </>
            )}
            <Pressable onPress={() => setConfirmingMember(null)} hitSlop={10}>
              <Text style={styles.modalCancelText}>Cancelar</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Modal: Confirmar Payout Recebido */}
      <Modal visible={confirmingPayout} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>
              Recebeste {totalPayout.toLocaleString('pt-AO')} Kz
            </Text>
            <Text style={styles.modalSubtitle}>Queres registar como entrada no teu caixa?</Text>

            <Pressable style={styles.modalOptionBtn} onPress={() => confirmPayout(true)}>
              <Text style={styles.modalOptionText}>Sim, registar</Text>
            </Pressable>

            <Pressable style={styles.modalOptionBtnSecondary} onPress={() => confirmPayout(false)}>
              <Text style={styles.modalOptionTextSecondary}>Não, só avançar a ronda</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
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
    ...theme.typography.headlineMd,
    color: theme.colors.onBackground,
    fontSize: 18,
  },
  listContent: {
    paddingHorizontal: theme.spacing.marginMobile,
    paddingTop: theme.spacing.stackLg,
    paddingBottom: 40,
  },
  mainCard: {
    backgroundColor: theme.colors.surfaceContainerLowest,
    borderRadius: theme.rounded.lg,
    padding: theme.spacing.stackLg,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
    marginBottom: theme.spacing.stackMd,
  },
  cardTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: theme.spacing.stackSm,
  },
  badgeLabel: {
    ...theme.typography.labelBold,
    color: theme.colors.primary,
    fontSize: 11,
    letterSpacing: 0.8,
  },
  membersCountBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.surfaceContainerLow,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: theme.rounded.full,
    gap: 4,
  },
  membersCountText: {
    ...theme.typography.labelBold,
    color: theme.colors.onSurfaceVariant,
    fontSize: 12,
  },
  groupTitle: {
    ...theme.typography.headlineLg,
    color: theme.colors.onBackground,
    fontSize: 24,
    fontWeight: '800',
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.stackMd,
    marginTop: theme.spacing.stackMd,
  },
  progressTrack: {
    flex: 1,
    height: 8,
    backgroundColor: theme.colors.surfaceContainerHigh,
    borderRadius: theme.rounded.full,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: theme.colors.primary,
  },
  cycleText: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
    fontSize: 13,
  },
  divider: {
    height: 1,
    backgroundColor: theme.colors.surfaceContainer,
    marginVertical: theme.spacing.stackLg,
  },
  amountLabel: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
    fontSize: 13,
  },
  amountValue: {
    ...theme.typography.headlineLg,
    color: theme.colors.onBackground,
    fontSize: 28,
    fontWeight: '800',
    marginTop: 2,
  },
  amountUnit: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
    fontSize: 16,
    fontWeight: '400',
  },
  receiverCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.surfaceContainerLow,
    borderRadius: theme.rounded.lg,
    padding: theme.spacing.stackLg,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
    marginBottom: theme.spacing.stackLg,
    gap: theme.spacing.stackMd,
  },
  receiverAvatarBadge: {
    width: 48,
    height: 48,
    borderRadius: theme.rounded.full,
    backgroundColor: theme.colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  receiverInfo: {
    flex: 1,
  },
  receiverSubtext: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
    fontSize: 12,
  },
  receiverName: {
    ...theme.typography.headlineMd,
    color: theme.colors.onBackground,
    fontSize: 18,
    fontWeight: '700',
    marginTop: 2,
  },
  receiverAmountBox: {
    alignItems: 'flex-end',
  },
  receiverAmountLabel: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
    fontSize: 12,
  },
  receiverAmountValue: {
    ...theme.typography.headlineMd,
    color: theme.colors.primary,
    fontSize: 18,
    fontWeight: '800',
  },
  receiverAmountKz: {
    fontSize: 12,
    fontWeight: '400',
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: theme.spacing.stackMd,
  },
  sectionTitle: {
    ...theme.typography.headlineMd,
    color: theme.colors.onBackground,
    fontSize: 18,
    fontWeight: '700',
  },
  sectionSubtext: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
    fontSize: 12,
  },
  memberCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: theme.colors.surfaceContainerLowest,
    borderRadius: theme.rounded.md,
    padding: theme.spacing.stackMd,
    marginBottom: theme.spacing.stackSm,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
  },
  memberCardHighlight: {
    borderLeftWidth: 4,
    borderLeftColor: theme.colors.tertiary,
  },
  memberLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.stackMd,
    flex: 1,
  },
  avatarImage: {
    width: 40,
    height: 40,
    borderRadius: theme.rounded.full,
  },
  avatarPlaceholder: {
    width: 40,
    height: 40,
    borderRadius: theme.rounded.full,
    backgroundColor: theme.colors.surfaceContainerHigh,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarLetter: {
    ...theme.typography.labelBold,
    color: theme.colors.onBackground,
    fontSize: 16,
  },
  memberName: {
    ...theme.typography.labelBold,
    color: theme.colors.onBackground,
    fontSize: 15,
  },
  memberCycleMeta: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
    fontSize: 12,
    marginTop: 2,
  },
  paidCircle: {
    width: 32,
    height: 32,
    borderRadius: theme.rounded.full,
    backgroundColor: theme.colors.surfaceContainerLow,
    justifyContent: 'center',
    alignItems: 'center',
  },
  actionBtn: {
    height: 56, // Fat-Finger
    backgroundColor: theme.colors.primary,
    borderRadius: theme.rounded.full,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    marginTop: theme.spacing.stackLg,
  },
  actionBtnText: {
    ...theme.typography.mobileAction,
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
  },
  payoutBtn: {
    height: 56,
    backgroundColor: theme.colors.primary,
    borderRadius: theme.rounded.full,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    marginTop: theme.spacing.stackLg,
  },
  payoutBtnText: {
    ...theme.typography.mobileAction,
    color: theme.colors.onPrimary,
    fontSize: 16,
    fontWeight: '700',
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
    flex: 1,
  },
  modalSubtitle: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
    fontSize: 14,
  },
  modalOptionBtn: {
    height: 52,
    backgroundColor: theme.colors.primary,
    borderRadius: theme.rounded.default,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: theme.spacing.stackSm,
  },
  modalOptionText: {
    ...theme.typography.labelBold,
    color: theme.colors.onPrimary,
    fontSize: 15,
  },
  modalOptionBtnSecondary: {
    height: 52,
    backgroundColor: theme.colors.surfaceContainerLow,
    borderRadius: theme.rounded.default,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
  },
  modalOptionTextSecondary: {
    ...theme.typography.labelBold,
    color: theme.colors.onBackground,
    fontSize: 15,
  },
  modalCancelText: {
    color: theme.colors.onSurfaceVariant,
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
    paddingVertical: 12,
  },
  headerActions: { flexDirection: 'row', gap: 16 },
});