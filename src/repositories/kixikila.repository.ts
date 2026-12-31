import { kixikilaContributions, kixikilaGroups, kixikilaMembers, kixikilaRounds } from '@/src/db/schema';
import { and, desc, eq, inArray, isNull, sql } from 'drizzle-orm';
import type { ExpoSQLiteDatabase } from 'drizzle-orm/expo-sqlite';
import { randomUUID } from 'expo-crypto';
import * as Notifications from 'expo-notifications';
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
        console.log(roundNumber);

        const receiver = await this.db.select().from(kixikilaMembers).where(eq(kixikilaMembers.id, receiverMemberId));
        const groupData = await this.db.select().from(kixikilaGroups).where(eq(kixikilaGroups.id, groupId));

        await this.db.insert(kixikilaRounds).values({ id: roundId, groupId, roundNumber, receiverMemberId, dueDate });

        const members = await this.db.select().from(kixikilaMembers).where(eq(kixikilaMembers.groupId, groupId));
        for (const member of members) {
            await this.db.insert(kixikilaContributions).values({ id: randomUUID(), roundId, memberId: member.id, paid: false });
        }

        const reminderDate = new Date(dueDate);
        reminderDate.setDate(reminderDate.getDate() - 1);

        if (reminderDate.getTime() > Date.now()) {
            await Notifications.scheduleNotificationAsync({
                content: {
                    title: 'Kixikila',
                    body: `Amanhã é o dia de "${groupData[0]?.name}" — ${receiver[0]?.isMe ? 'é a tua vez de receber!' : `é a vez de ${receiver[0]?.name}.`}`,
                    data: { type: 'kixikila_reminder', groupId },
                },
                trigger: {
                    type: Notifications.SchedulableTriggerInputTypes.DATE,
                    date: reminderDate,
                    channelId: 'default',
                },
            });
        }

        return roundId;
    }

    async getAllGroups() {
        const groups = await this.db.select().from(kixikilaGroups).where(isNull(kixikilaGroups.deletedAt));

        // Conta membros por grupo — feito em queries separadas por simplicidade,
        // volume de grupos por utilizadora é sempre pequeno (raramente >5).
        const withCounts = await Promise.all(
            groups.map(async (g) => {
                const [result] = await this.db
                    .select({ count: sql<number>`COUNT(*)` })
                    .from(kixikilaMembers)
                    .where(eq(kixikilaMembers.groupId, g.id));

                // Extras só para apresentar o grupo (nomes dos membros e próxima data).
                const names = await this.db
                    .select({ name: kixikilaMembers.name })
                    .from(kixikilaMembers)
                    .where(eq(kixikilaMembers.groupId, g.id))
                    .orderBy(kixikilaMembers.turnOrder)
                    .limit(5);
                const [openRound] = await this.db
                    .select({ dueDate: kixikilaRounds.dueDate })
                    .from(kixikilaRounds)
                    .where(and(eq(kixikilaRounds.groupId, g.id), eq(kixikilaRounds.status, 'aberta')))
                    .limit(1);

                return {
                    ...g,
                    membersCount: result?.count ?? 0,
                    memberNames: names.map((n) => n.name),
                    nextDue: openRound?.dueDate ?? null,
                };
            })
        );

        return withCounts;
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

    // Quando ela é quem recebe a ronda (payout completo) — esse sim é
    // dinheiro que pode alimentar a poupança, é um ganho real dela.
    async registerPayoutReceived(amount: number, logAsCash: boolean) {
        if (!logAsCash) return;
        const expenseRepo = new ExpenseRepository(this.db);
        await expenseRepo.create({
            type: 'extra',
            category: 'kixikila_externa',
            description: 'Recebi a minha kixikila',
            amount,

        });
    }

    // Fecha a ronda atual e abre a seguinte automaticamente, passando a vez
    // ao próximo membro na ordem (ou volta ao primeiro, o ciclo recomeça).
    // DENTRO DE KixikilaRepository.ts

    async closeRoundAndAdvance(groupId: string) {
        const { currentRound, members } = await this.getGroupDetail(groupId);
        if (!currentRound) return;

        // 1. Marcar a ronda atual como concluída
        await this.db
            .update(kixikilaRounds)
            .set({ status: 'concluida' })
            .where(eq(kixikilaRounds.id, currentRound.id));

        // 2. Determinar o próximo beneficiário na ordem (turnOrder)
        const currentReceiver = members.find((m) => m.id === currentRound.receiverMemberId);
        const nextIndex = members.findIndex((m) => m.id === currentReceiver?.id) + 1;
        const nextReceiver = members[nextIndex] ?? members[0]; // Volta ao início se acabou o ciclo

        const group = await this.db
            .select()
            .from(kixikilaGroups)
            .where(eq(kixikilaGroups.id, groupId));

        // 3. CALCULAR A PRÓXIMA DATA LIMITE DE FORMA LIMPA
        // Usamos a data de hoje como base para garantir que a contagem regresse a ~30 dias (mensal) ou ~7 dias (semanal)
        const nextDueDate = new Date();

        if (group[0].frequency === 'semanal') {
            nextDueDate.setDate(nextDueDate.getDate() + 7);
        } else {
            nextDueDate.setMonth(nextDueDate.getMonth() + 1);
        }

        // 4. Abrir a nova ronda com a data corrigida
        return this.openNextRound(groupId, nextReceiver.id, nextDueDate);
    }

    // Marcar que alguém pagou é SÓ um registo social/organizativo (checklist
    // de quem já contribuiu nesta ronda) — nunca mexe no caixa dela, porque
    // o dinheiro dos outros membros não é rendimento próprio, é custódia.
    async markContributionPaid(contributionId: string) {
        await this.db
            .update(kixikilaContributions)
            .set({ paid: true, paidAt: new Date() })
            .where(eq(kixikilaContributions.id, contributionId));
    }

    // Quando é ELA a pagar a própria quota, isso É uma saída real de dinheiro —
    // regista-se sempre como gasto, sem perguntar nada (não há ambiguidade
    // possível: se é ela a pagar, o dinheiro sai da mão dela, ponto final).
    async payMyContribution(contributionId: string, groupName: string, amount: number) {
        const expenseRepo = new ExpenseRepository(this.db);
        await expenseRepo.create({
            type: 'gasto',
            category: 'quota_kixikila',
            description: `Paguei a quota — ${groupName}`,
            amount,
        });
        await this.markContributionPaid(contributionId);
    }

    async canEditStructure(groupId: string): Promise<boolean> {
        const [result] = await this.db
            .select({ count: sql<number>`COUNT(*)` })
            .from(kixikilaContributions)
            .innerJoin(kixikilaRounds, eq(kixikilaRounds.id, kixikilaContributions.roundId))
            .where(and(eq(kixikilaRounds.groupId, groupId), eq(kixikilaContributions.paid, true)));

        return (result?.count ?? 0) === 0;
    }

    async updateGroupMeta(groupId: string, data: { name?: string; frequency?: 'semanal' | 'mensal' }) {
        await this.db.update(kixikilaGroups).set(data).where(eq(kixikilaGroups.id, groupId));
    }

    async archiveGroup(groupId: string) {
        await this.db.update(kixikilaGroups).set({ deletedAt: new Date() }).where(eq(kixikilaGroups.id, groupId));
    }

    async deleteGroupPermanently(groupId: string) {
        // Só chamar depois de confirmar canEditStructure() === true
        await this.db.delete(kixikilaContributions).where(
            inArray(kixikilaContributions.roundId, this.db.select({ id: kixikilaRounds.id }).from(kixikilaRounds).where(eq(kixikilaRounds.groupId, groupId)))
        );
        await this.db.delete(kixikilaRounds).where(eq(kixikilaRounds.groupId, groupId));
        await this.db.delete(kixikilaMembers).where(eq(kixikilaMembers.groupId, groupId));
        await this.db.delete(kixikilaGroups).where(eq(kixikilaGroups.id, groupId));
    }

    async updateGroupFrequencyAndResetRounds(
        groupId: string,
        data: { name: string; frequency: 'semanal' | 'mensal' }
    ) {
        // 1. Atualizar meta do grupo (nome e frequência)
        await this.db
            .update(kixikilaGroups)
            .set({
                name: data.name,
                frequency: data.frequency,
            })
            .where(eq(kixikilaGroups.id, groupId));

        // 2. Apagar contribuições e rondas existentes deste grupo
        const existingRounds = await this.db
            .select({ id: kixikilaRounds.id })
            .from(kixikilaRounds)
            .where(eq(kixikilaRounds.groupId, groupId));

        if (existingRounds.length > 0) {
            const roundIds = existingRounds.map((r) => r.id);
            await this.db
                .delete(kixikilaContributions)
                .where(inArray(kixikilaContributions.roundId, roundIds));

            await this.db
                .delete(kixikilaRounds)
                .where(eq(kixikilaRounds.groupId, groupId));
        }

        // 3. Obter o primeiro membro na ordem de recebimento (turnOrder = 1)
        const members = await this.db
            .select()
            .from(kixikilaMembers)
            .where(eq(kixikilaMembers.groupId, groupId))
            .orderBy(kixikilaMembers.turnOrder);

        const firstReceiver = members[0];
        if (!firstReceiver) return;

        // 4. Recalcular a nova dueDate inicial baseada na nova frequência
        const newDueDate = new Date();
        if (data.frequency === 'semanal') {
            newDueDate.setDate(newDueDate.getDate() + 7);
        } else {
            newDueDate.setMonth(newDueDate.getMonth() + 1);
        }

        // 5. Reabrir a ronda 1 do zero com os novos parâmetros
        return this.openNextRound(groupId, firstReceiver.id, newDueDate);
    }
}