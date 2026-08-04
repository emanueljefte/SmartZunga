import { ScreenHeader } from '@/src/components/ScreenHeader';
import { COLORS } from '@/src/constants/colors';
import { db } from '@/src/db/client';
import { KixikilaRepository } from '@/src/repositories/kixikila.repository';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { CheckCircle2, Circle, Gift } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, Text, View } from 'react-native';

const kixikilaRepo = new KixikilaRepository(db);

type Member = { id: string; name: string; isMe: boolean; turnOrder: number };
type Contribution = { id: string; memberId: string; paid: boolean };

export default function KixikilaDetalhe() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [group, setGroup] = useState<any>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [currentRound, setCurrentRound] = useState<any>(null);
  const [contributions, setContributions] = useState<Contribution[]>([]);
  const [confirmingMember, setConfirmingMember] = useState<{ contribution: Contribution; member: Member } | null>(null);
  const [confirmingPayout, setConfirmingPayout] = useState(false);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [id])
  );

  async function load() {
    const detail = await kixikilaRepo.getGroupDetail(id);
    setGroup(detail.group);
    setMembers(detail.members);
    setCurrentRound(detail.currentRound);
    setContributions(detail.contributions);
  }

  async function confirmPayment(logAsCash: boolean) {
    if (!confirmingMember) return;
    await kixikilaRepo.markContributionPaid(
      confirmingMember.contribution.id,
      logAsCash,
      confirmingMember.member.name
    );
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

  if (!group || !currentRound) return null;

  const receiver = members.find((m) => m.id === currentRound.receiverMemberId);
  const allPaid = contributions.every((c) => c.paid);
  const paidCount = contributions.filter((c) => c.paid).length;

  return (
    <View style={styles.container}>
      <ScreenHeader title={group.name} />

      <View style={styles.roundCard}>
        <Text style={styles.roundLabel}>Ronda {currentRound.roundNumber} — recebe</Text>
        <Text style={styles.roundReceiver}>{receiver?.isMe ? 'Tu' : receiver?.name}</Text>
        <Text style={styles.roundMeta}>{paidCount} de {members.length} já contribuíram</Text>

        {allPaid && receiver?.isMe && (
          <Pressable style={styles.payoutBtn} onPress={() => setConfirmingPayout(true)}>
            <Gift color="#FFFFFF" size={16} />
            <Text style={styles.payoutBtnText}>Recebi a minha kixikila</Text>
          </Pressable>
        )}
        {allPaid && !receiver?.isMe && (
          <Pressable style={styles.payoutBtn} onPress={() => confirmPayout(false)}>
            <Text style={styles.payoutBtnText}>Entregar e avançar ronda</Text>
          </Pressable>
        )}
      </View>

      <Text style={styles.listTitle}>Contribuições desta ronda</Text>

      <FlatList
        data={contributions}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => {
          const member = members.find((m) => m.id === item.memberId);
          if (!member) return null;
          return (
            <Pressable
              style={styles.memberRow}
              disabled={item.paid}
              onPress={() => setConfirmingMember({ contribution: item, member })}
            >
              {item.paid ? (
                <CheckCircle2 color={COLORS.primary} size={22} />
              ) : (
                <Circle color={COLORS.textMuted} size={22} />
              )}
              <Text style={[styles.memberName, item.paid && styles.memberNamePaid]}>
                {member.isMe ? 'Tu' : member.name}
              </Text>
              <Text style={styles.memberAmount}>{group.contributionAmount.toLocaleString('pt-AO')} Kz</Text>
            </Pressable>
          );
        }}
      />

      {/* Confirmar contribuição individual */}
      <Modal visible={!!confirmingMember} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>{confirmingMember?.member.name} entregou a quota</Text>
            <Text style={styles.modalSubtitle}>Esse dinheiro passou pela tua mão?</Text>

            <Pressable style={styles.modalOption} onPress={() => confirmPayment(true)}>
              <Text style={styles.modalOptionText}>Sim, registar no meu caixa</Text>
            </Pressable>
            <Pressable style={styles.modalOption} onPress={() => confirmPayment(false)}>
              <Text style={styles.modalOptionText}>Não, só confirmar que pagou</Text>
            </Pressable>
            <Pressable style={styles.modalCancel} onPress={() => setConfirmingMember(null)}>
              <Text style={styles.modalCancelText}>Cancelar</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Confirmar payout recebido por mim */}
      <Modal visible={confirmingPayout} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>Recebeste {(group.contributionAmount * members.length).toLocaleString('pt-AO')} Kz</Text>
            <Text style={styles.modalSubtitle}>Queres registar como entrada no teu caixa?</Text>

            <Pressable style={styles.modalOption} onPress={() => confirmPayout(true)}>
              <Text style={styles.modalOptionText}>Sim, registar</Text>
            </Pressable>
            <Pressable style={styles.modalOption} onPress={() => confirmPayout(false)}>
              <Text style={styles.modalOptionText}>Não, só avançar a ronda</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  roundCard: { backgroundColor: COLORS.surface, borderRadius: 16, padding: 20, marginHorizontal: 20, alignItems: 'center' },
  roundLabel: { color: COLORS.textMuted, fontSize: 13 },
  roundReceiver: { color: COLORS.accent, fontSize: 24, fontWeight: '700', marginTop: 4 },
  roundMeta: { color: COLORS.textMuted, fontSize: 13, marginTop: 4 },
  payoutBtn: { flexDirection: 'row', gap: 8, alignItems: 'center', backgroundColor: COLORS.primary, borderRadius: 12, paddingVertical: 12, paddingHorizontal: 20, marginTop: 16 },
  payoutBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '600' },
  listTitle: { color: COLORS.textMuted, fontSize: 13, fontWeight: '600', textTransform: 'uppercase', marginHorizontal: 20, marginTop: 24, marginBottom: 8 },
  list: { paddingHorizontal: 20, gap: 8, paddingBottom: 40 },
  memberRow: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: COLORS.surface, borderRadius: 12, padding: 14 },
  memberName: { flex: 1, color: '#FFFFFF', fontSize: 14 },
  memberNamePaid: { color: COLORS.textMuted },
  memberAmount: { color: COLORS.textMuted, fontSize: 13 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center' },
  modalBox: { backgroundColor: COLORS.surface, borderRadius: 16, padding: 20, width: '85%' },
  modalTitle: { color: '#FFFFFF', fontSize: 16, fontWeight: '600' },
  modalSubtitle: { color: COLORS.textMuted, fontSize: 13, marginTop: 4, marginBottom: 14 },
  modalOption: { backgroundColor: COLORS.background, borderRadius: 12, paddingVertical: 14, alignItems: 'center', marginBottom: 8 },
  modalOptionText: { color: '#FFFFFF', fontSize: 14, fontWeight: '600' },
  modalCancel: { paddingVertical: 10, alignItems: 'center' },
  modalCancelText: { color: COLORS.textMuted, fontSize: 13 },
});