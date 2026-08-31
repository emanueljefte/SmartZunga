import { theme } from '@/src/constants/theme';
import { db } from '@/src/db/client';
import { KixikilaRepository } from '@/src/repositories/kixikila.repository';
import { router, useFocusEffect } from 'expo-router';
import {
  ArrowLeft,
  ChevronRight,
  PiggyBank,
  Plus,
  TrendingUp,
  Users,
} from 'lucide-react-native';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

const kixikilaRepo = new KixikilaRepository(db);

type Group = {
  id: string;
  name: string;
  contributionAmount: number;
  frequency: string;
  membersCount?: number;
  currentCycle?: number;
  totalCycles?: number;
};

export default function KixikilaList() {
  const [groups, setGroups] = useState<Group[]>([]);
  const [loading, setLoading] = useState(true);

  useFocusEffect(
    useCallback(() => {
      loadGroups();
    }, [])
  );

  async function loadGroups() {
    setLoading(true);
    try {
      const data = await kixikilaRepo.getAllGroups();
      setGroups(data);
    } catch {
      // Tratamento de erro
    } finally {
      setLoading(false);
    }
  }

  return (
    <View style={styles.container}>
      {/* 1. Header do Ecrã */}
      <View style={styles.header}>
        <Pressable style={styles.backBtn} onPress={() => router.back()} hitSlop={12}>
          <ArrowLeft size={22} color={theme.colors.onBackground} />
        </Pressable>
        <Text style={styles.headerTitle}>Kixikila</Text>
        <View style={{ width: 40 }} />
      </View>

      {loading ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={theme.colors.primary} />
        </View>
      ) : groups.length === 0 ? (
        /* 2. State Vazio (Empty State) de Alto Impacto Visual */
        <View style={styles.emptyContainer}>
          <View style={styles.emptyCard}>
            <View style={styles.emptyIconCircle}>
              <PiggyBank color={theme.colors.primary} size={42} />
            </View>
            <Text style={styles.emptyTitle}>Sem Kixikilas Registadas</Text>
            <Text style={styles.emptyText}>
              A Kixikila ajuda-te a gerir poupanças comunitárias e rotações de dinheiro com os teus grupos de confiança.
            </Text>

            <Pressable
              style={styles.emptyCta}
              onPress={() => router.push('/(tabs)/mais/kixikila/novo')}
            >
              <Plus color="#fff" size={20} />
              <Text style={styles.emptyCtaText}>Criar Primeira Kixikila</Text>
            </Pressable>
          </View>
        </View>
      ) : (
        /* 3. Lista de Grupos de Kixikila */
        <FlatList
          keyboardShouldPersistTaps="handled"
          data={groups}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          ListHeaderComponent={
            <View style={styles.summaryBanner}>
              <View style={styles.bannerIconCircle}>
                <TrendingUp size={22} color={theme.colors.primary} />
              </View>
              <View style={styles.bannerTextGroup}>
                <Text style={styles.bannerTitle}>Poupança Comunitária</Text>
                <Text style={styles.bannerSub}>
                  Tens {groups.length} {groups.length === 1 ? 'grupo ativo' : 'grupos ativos'} neste momento.
                </Text>
              </View>
            </View>
          }
          renderItem={({ item }) => (
            <Pressable
              style={styles.groupCard}
              onPress={() => router.push(`/(tabs)/mais/kixikila/${item.id}`)}
            >
              <View style={styles.cardHeader}>
                <View style={styles.cardHeaderLeft}>
                  <View style={styles.groupIconCircle}>
                    <Users size={20} color={theme.colors.primary} />
                  </View>
                  <View style={styles.groupTitleGroup}>
                    <Text style={styles.groupName} numberOfLines={1}>
                      {item.name}
                    </Text>
                    {item.membersCount && (
                      <Text style={styles.groupMembersText}>
                        {item.membersCount} membros participando
                      </Text>
                    )}
                  </View>
                </View>
                <ChevronRight size={18} color={theme.colors.outline} />
              </View>

              <View style={styles.cardDivider} />

              <View style={styles.cardFooter}>
                <View>
                  <Text style={styles.amountLabel}>Contribuição</Text>
                  <Text style={styles.amountValue}>
                    {item.contributionAmount.toLocaleString('pt-AO')}{' '}
                    <Text style={styles.amountUnit}>Kz / {item.frequency}</Text>
                  </Text>
                </View>

                {item.currentCycle && item.totalCycles && (
                  <View style={styles.cycleBadge}>
                    <Text style={styles.cycleBadgeText}>
                      Ciclo {item.currentCycle}/{item.totalCycles}
                    </Text>
                  </View>
                )}
              </View>
            </Pressable>
          )}
        />
      )}

      {/* 4. Floating Action Button (FAB) quando a lista não está vazia */}
      {groups.length > 0 && (
        <Pressable
          style={styles.fab}
          onPress={() => router.push('/(tabs)/mais/kixikila/novo')}
        >
          <Plus color="#fff" size={26} />
        </Pressable>
      )}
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
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: theme.spacing.marginMobile,
    paddingBottom: 40,
  },
  emptyCard: {
    backgroundColor: theme.colors.surfaceContainerLowest,
    borderRadius: theme.rounded.lg,
    padding: theme.spacing.stackLg,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
  },
  emptyIconCircle: {
    width: 72,
    height: 72,
    borderRadius: theme.rounded.full,
    backgroundColor: theme.colors.surfaceContainerLow,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: theme.spacing.stackMd,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
  },
  emptyTitle: {
    ...theme.typography.headlineLg,
    color: theme.colors.onBackground,
    fontSize: 20,
    fontWeight: '700',
    marginBottom: theme.spacing.stackSm,
  },
  emptyText: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: theme.spacing.stackLg,
  },
  emptyCta: {
    height: 56,
    width: '100%',
    backgroundColor: theme.colors.primary,
    borderRadius: theme.rounded.full,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
  },
  emptyCtaText: {
    ...theme.typography.mobileAction,
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
  },
  listContent: {
    paddingHorizontal: theme.spacing.marginMobile,
    paddingTop: theme.spacing.stackLg,
    paddingBottom: 100,
  },
  summaryBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.surfaceContainerLow,
    borderRadius: theme.rounded.md,
    padding: theme.spacing.stackMd,
    marginBottom: theme.spacing.stackLg,
    gap: theme.spacing.stackMd,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
  },
  bannerIconCircle: {
    width: 44,
    height: 44,
    borderRadius: theme.rounded.full,
    backgroundColor: theme.colors.surfaceContainerHigh,
    justifyContent: 'center',
    alignItems: 'center',
  },
  bannerTextGroup: {
    flex: 1,
  },
  bannerTitle: {
    ...theme.typography.labelBold,
    color: theme.colors.onBackground,
    fontSize: 15,
  },
  bannerSub: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
    fontSize: 13,
    marginTop: 2,
  },
  groupCard: {
    backgroundColor: theme.colors.surfaceContainerLowest,
    borderRadius: theme.rounded.lg,
    padding: theme.spacing.stackMd,
    marginBottom: theme.spacing.stackMd,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cardHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.stackMd,
    flex: 1,
  },
  groupIconCircle: {
    width: 42,
    height: 42,
    borderRadius: theme.rounded.full,
    backgroundColor: theme.colors.surfaceContainerLow,
    justifyContent: 'center',
    alignItems: 'center',
  },
  groupTitleGroup: {
    flex: 1,
  },
  groupName: {
    ...theme.typography.headlineMd,
    color: theme.colors.onBackground,
    fontSize: 17,
    fontWeight: '700',
  },
  groupMembersText: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
    fontSize: 12,
    marginTop: 2,
  },
  cardDivider: {
    height: 1,
    backgroundColor: theme.colors.surfaceContainer,
    marginVertical: theme.spacing.stackMd,
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  amountLabel: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
    fontSize: 12,
  },
  amountValue: {
    ...theme.typography.headlineLg,
    color: theme.colors.primary,
    fontSize: 18,
    fontWeight: '800',
    marginTop: 2,
  },
  amountUnit: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
    fontSize: 13,
    fontWeight: '400',
  },
  cycleBadge: {
    backgroundColor: theme.colors.surfaceContainerLow,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: theme.rounded.full,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
  },
  cycleBadgeText: {
    ...theme.typography.labelBold,
    color: theme.colors.onSurfaceVariant,
    fontSize: 12,
  },
  fab: {
    position: 'absolute',
    bottom: theme.spacing.marginMobile,
    right: theme.spacing.marginMobile,
    width: 60,
    height: 60,
    borderRadius: theme.rounded.full,
    backgroundColor: theme.colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
  },
});