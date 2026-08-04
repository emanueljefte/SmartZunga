import { kixikilaContributions, kixikilaGroups, kixikilaMembers, kixikilaRounds } from '@/src/db/schema';
import { and, desc, eq, isNull } from 'drizzle-orm';
import type { ExpoSQLiteDatabase } from 'drizzle-orm/expo-sqlite';
import { randomUUID } from 'expo-crypto';
import { ExpenseRepository } from './expense.repository';

type NewMember = { name: string; phone?: string; isMe?: boolean };
type NewGroup = {
    name: string;
    contributionAmount: number;
    frequency: 'semanal' | 'mensal';
    members: NewMember[]; // já na ordem de recebimento
};

export class KixikilaRepository {
    constructor(private db: ExpoSQLiteDatabase<any>) { }

    async createGroup(data: NewGroup) {
        const groupId = randomUUID();
        const startDate = new Date();

        await this.db.insert(kixikilaGroups).values({
            id: groupId,
            name: data.name,
            contributionAmount: data.contributionAmount,
            frequency: data.frequency,
            startDate,
        });

        const memberIds: string[] = [];
        for (let i = 0; i < data.members.length; i++) {
            const memberId = randomUUID();
            memberIds.push(memberId);
            await this.db.insert(kixikilaMembers).values({
                id: memberId,
                groupId,
                name: data.members[i].name,
                phone: data.members[i].phone,
                turnOrder: i + 1,
                isMe: data.members[i].isMe ?? false,
            });
        }

        // Abre a 1ª ronda automaticamente — o grupo nasce já pronto a receber contribuições.
        await this.openNextRound(groupId, memberIds[0], startDate);

        return groupId;
    }

    private async openNextRound(groupId: string, receiverMemberId: string, dueDate: Date) {
        const [lastRound] = await this.db
            .select()
            .from(kixikilaRounds)
            .where(eq(kixikilaRounds.groupId, groupId))
            .orderBy(desc(kixikilaRounds.roundNumber))
            .limit(1);

        const roundId = randomUUID();
        const roundNumber = (lastRound?.roundNumber ?? 0) + 1;

        await this.db.insert(kixikilaRounds).values({ id: roundId, groupId, roundNumber, receiverMemberId, dueDate });

        const members = await this.db.select().from(kixikilaMembers).where(eq(kixikilaMembers.groupId, groupId));
        for (const member of members) {
            await this.db.insert(kixikilaContributions).values({ id: randomUUID(), roundId, memberId: member.id, paid: false });
        }

        return roundId;
    }

    async getAllGroups() {
        return this.db.select().from(kixikilaGroups).where(isNull(kixikilaGroups.deletedAt));
    }

    async getGroupDetail(groupId: string) {
        const [group] = await this.db.select().from(kixikilaGroups).where(eq(kixikilaGroups.id, groupId));
        const members = await this.db
            .select()
            .from(kixikilaMembers)
            .where(eq(kixikilaMembers.groupId, groupId))
            .orderBy(kixikilaMembers.turnOrder);

        const [currentRound] = await this.db
            .select()
            .from(kixikilaRounds)
            .where(and(eq(kixikilaRounds.groupId, groupId), eq(kixikilaRounds.status, 'aberta')))
            .limit(1);

        const contributions = currentRound
            ? await this.db.select().from(kixikilaContributions).where(eq(kixikilaContributions.roundId, currentRound.id))
            : [];

        return { group, members, currentRound, contributions };
    }

    async markContributionPaid(contributionId: string, logAsCash: boolean, memberName?: string) {
        await this.db
            .update(kixikilaContributions)
            .set({ paid: true, paidAt: new Date() })
            .where(eq(kixikilaContributions.id, contributionId));

        // Opcional: regista como entrada no caixa (ex: quando ela é quem guarda
        // o dinheiro arrecadado até ao dia do pagamento) — não conta como lucro
        // do negócio, por isso entra como "recompensa" (dinheiro que entra na
        // mão sem ser venda), nunca mistura com o lucro real de vendas.
        if (logAsCash) {
            const expenseRepo = new ExpenseRepository(this.db);
            await expenseRepo.create({
                type: 'entrada',
                category: 'Gift',
                description: `Quota kixikila${memberName ? ` — ${memberName}` : ''}`,
                amount: 0, // preenchido pelo chamador, ver ecrã
            });
        }
    }

    // Quando ela é quem recebe a ronda (payout completo) — esse sim é
    // dinheiro que pode alimentar a poupança, é um ganho real dela.
    async registerPayoutReceived(amount: number, logAsCash: boolean) {
        if (!logAsCash) return;
        const expenseRepo = new ExpenseRepository(this.db);
        await expenseRepo.create({
            type: 'entrada',
            category: 'Gift',
            description: 'Recebi a minha kixikila',
            amount,
        });
    }

    // Fecha a ronda atual e abre a seguinte automaticamente, passando a vez
    // ao próximo membro na ordem (ou volta ao primeiro, o ciclo recomeça).
    async closeRoundAndAdvance(groupId: string) {
        const { currentRound, members } = await this.getGroupDetail(groupId);
        if (!currentRound) return;

        await this.db.update(kixikilaRounds).set({ status: 'concluida' }).where(eq(kixikilaRounds.id, currentRound.id));

        const currentReceiver = members.find((m) => m.id === currentRound.receiverMemberId);
        const nextIndex = members.findIndex((m) => m.id === currentReceiver?.id) + 1;
        const nextReceiver = members[nextIndex] ?? members[0]; // volta ao início se acabou a volta

        const group = await this.db.select().from(kixikilaGroups).where(eq(kixikilaGroups.id, groupId));
        const nextDueDate = new Date(currentRound.dueDate);
        if (group[0].frequency === 'semanal') nextDueDate.setDate(nextDueDate.getDate() + 7);
        else nextDueDate.setMonth(nextDueDate.getMonth() + 1);

        return this.openNextRound(groupId, nextReceiver.id, nextDueDate);
    }
}