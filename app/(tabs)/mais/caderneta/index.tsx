import { ScreenHeader } from '@/src/components/ScreenHeader';
import { Skeleton } from '@/src/components/Skeleton';
import { SkeletonList } from '@/src/components/SkeletonList';
import { theme } from '@/src/constants/theme';
import { db } from '@/src/db/client';
import { InvoiceRepository } from '@/src/repositories/invoice.repository';
import { router, useFocusEffect } from 'expo-router';
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Check,
  Clock,
  Filter,
  Wallet
} from 'lucide-react-native';
import { useCallback, useState } from 'react';
import {
  FlatList,
  Image,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View
} from 'react-native';

const invoiceRepo = new InvoiceRepository(db);

type Debt = {
  customerId: string;
  customerName: string;
  customerPhone: string | null;
  customerPhotoUri?: string | null;
  totalOwed: number;
  invoiceCount: number;
  lastPurchaseDate?: Date | string; // <-- Confirma que está definido
  isOverdue?: boolean;
  oldestDebtDate: Date | string;
};

type SortOption = 'valor' | 'antiguidade' | 'nome';

const SORT_LABELS: Record<SortOption, string> = {
  valor: 'Quem deve mais',
  antiguidade: 'Dívida mais antiga',
  nome: 'Nome (A-Z)',
};

// Helper isolado fora do componente
const getInitials = (name: string) => {
  const parts = name.trim().split(' ');
  if (parts.length >= 2 && parts[0][0] && parts[1][0]) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase();
};

export default function Caderneta() {
  const [debts, setDebts] = useState<Debt[]>([]);
  const [loading, setLoading] = useState(true);
  const [sortBy, setSortBy] = useState<SortOption>('valor');
  const [showSortMenu, setShowSortMenu] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let isMounted = true;
      setLoading(true);

      invoiceRepo
        .getDebtsByCustomer()
        .then((data) => {
          if (isMounted) {
            setDebts(data as Debt[]);
          }
        })
        .catch((err) => {
          console.error('Erro ao carregar dívidas:', err);
        })
        .finally(() => {
          if (isMounted) setLoading(false);
        });

      return () => {
        isMounted = false;
      };
    }, [])
  );

  const sortedDebts = [...debts].sort((a, b) => {
    if (sortBy === 'valor') return b.totalOwed - a.totalOwed;
    if (sortBy === 'antiguidade') {
      const timeA = new Date(a.oldestDebtDate).getTime();
      const timeB = new Date(b.oldestDebtDate).getTime();
      return timeA - timeB;
    }
    return a.customerName.localeCompare(b.customerName);
  });

  const totalGeral = debts.reduce((sum, d) => sum + d.totalOwed, 0);
  const totalVencidos = debts.filter((d) => d.isOverdue).length;

  if (loading) {
    return (
      <View style={styles.container}>
        <ScreenHeader title="Caderneta" />
        <Skeleton
          width="100%"
          height={90}
          borderRadius={16}
          style={{ marginHorizontal: 20, marginBottom: 20 }}
        />
        <SkeletonList count={5} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* 1. Header do Ecrã com Título e Botão Filtrar */}
      <View style={styles.header}>
        <Pressable
          style={({ pressed }) => [styles.backBtn, pressed && { opacity: 0.8 }]}
          onPress={() => router.back()}
          hitSlop={12}
        >
          <ArrowLeft size={22} color={theme.colors.onBackground} />
        </Pressable>
        <View>
          <Text style={styles.headerTitle}>Caderneta</Text>
          <Text style={styles.headerSubtitle}>Dívidas pendentes</Text>
        </View>

        <Pressable
          style={({ pressed }) => [styles.filterBtn, pressed && { opacity: 0.8 }]}
          onPress={() => setShowSortMenu(true)}
        >
          <Filter size={16} color={theme.colors.onBackground} />
          <Text style={styles.filterBtnText}>{SORT_LABELS[sortBy]}</Text>
        </Pressable>
      </View>

      <FlatList
        keyboardShouldPersistTaps="handled"
        data={sortedDebts}
        keyExtractor={(item) => item.customerId}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          <View style={styles.summaryCard}>
            <View style={styles.summaryHeaderRow}>
              <Wallet size={18} color={theme.colors.primary} />
              <Text style={styles.summaryLabel}>Total a Receber</Text>
            </View>

            <Text style={styles.summaryValue}>
              Kz {totalGeral.toLocaleString('pt-AO')}
            </Text>

            <View style={styles.summaryDivider} />

            <View style={styles.summaryStatsRow}>
              <View style={styles.statBox}>
                <Text style={styles.statLabel}>Clientes em Dívida</Text>
                <Text style={styles.statValue}>{debts.length}</Text>
              </View>

              <View style={styles.statBox}>
                <Text style={styles.statLabel}>Vencidos (&gt;30 dias)</Text>
                <Text
                  style={[
                    styles.statValue,
                    totalVencidos > 0 && styles.statValueDanger,
                  ]}
                >
                  {totalVencidos}
                </Text>
              </View>
            </View>
          </View>
        }
        ListEmptyComponent={
          <View style={styles.empty}>
            <View style={styles.emptyIconCircle}>
              <BookOpen color={theme.colors.outline} size={36} />
            </View>
            <Text style={styles.emptyTitle}>Ninguém te deve nada agora 🎉</Text>
            <Text style={styles.emptySubtext}>
              As vendas fiado registadas na caderneta aparecerão aqui.
            </Text>
          </View>
        }
        renderItem={({ item }) => {
          console.log(item);
          
          const isOverdue = item.isOverdue;

          return (
            <Pressable
              style={({ pressed }) => [
                styles.debtCard,
                isOverdue && styles.debtCardOverdue,
                pressed && { opacity: 0.92 },
              ]}
              onPress={() => router.push(`/(tabs)/mais/caderneta/${item.customerId}`)}
            >
              {/* Cabeçalho do Cartão com Avatar e Status */}
              <View style={styles.cardHeader}>
                <View style={styles.customerInfoRow}>
                  {item.customerPhotoUri ? (
                    <Image source={{ uri: item.customerPhotoUri }} style={styles.avatarImage} />
                  ) : (
                    <View style={styles.avatarPlaceholder}>
                      <Text style={styles.avatarText}>{getInitials(item.customerName)}</Text>
                    </View>
                  )}

                  <View style={styles.customerTextDetails}>
                    <View style={styles.nameRow}>
                      <Text style={styles.customerName}>{item.customerName}</Text>
                      {isOverdue && (
                        <View style={styles.overdueBadge}>
                          <Text style={styles.overdueBadgeText}>Vencido</Text>
                        </View>
                      )}
                    </View>

                    <View style={styles.lastPurchaseRow}>
                      {isOverdue ? (
                        <AlertTriangle size={12} color={theme.colors.error} />
                      ) : (
                        <Clock size={12} color={theme.colors.onSurfaceVariant} />
                      )}
                      <Text
                        style={[
                          styles.lastPurchaseText,
                          isOverdue && styles.lastPurchaseTextOverdue,
                        ]}
                      >
                        Última:{' '}
                        {item.lastPurchaseDate
                          ? new Date(
                              typeof item.lastPurchaseDate === 'number'
                                ? item.lastPurchaseDate * 1000
                                : item.lastPurchaseDate
                            ).toLocaleDateString('pt-AO', {
                              day: '2-digit',
                              month: 'short',
                              year: 'numeric',
                            })
                          : 'Sem data'}
                      </Text>
                    </View>
                  </View>
                </View>
              </View>

              {/* Corpo do Cartão: Valor Devido e Botão Registar Pagamento */}
              <View style={styles.cardBody}>
                <View>
                  <Text style={styles.owedLabel}>Dívida Atual</Text>
                  <Text style={styles.owedValue}>
                    Kz {item.totalOwed.toLocaleString('pt-AO')}
                  </Text>
                </View>

                <Pressable
                  style={({ pressed }) => [
                    styles.payBtn,
                    pressed && { opacity: 0.85 },
                  ]}
                  onPress={() =>
                    router.push(`/(tabs)/mais/caderneta/${item.customerId}?action=pay`)
                  }
                >
                  <Text style={styles.payBtnText}>Registar Pagamento</Text>
                </Pressable>
              </View>
            </Pressable>
          );
        }}
      />

      {/* Modal de Ordenação */}
      <Modal visible={showSortMenu} transparent animationType="fade">
        <Pressable style={styles.modalOverlay} onPress={() => setShowSortMenu(false)}>
          <Pressable style={styles.sortMenuBox} onPress={(e) => e.stopPropagation()}>
            <Text style={styles.sortMenuTitle}>Ordenar por</Text>
            {(Object.keys(SORT_LABELS) as SortOption[]).map((option) => (
              <Pressable
                key={option}
                style={styles.sortOption}
                onPress={() => {
                  setSortBy(option);
                  setShowSortMenu(false);
                }}
              >
                <Text style={styles.sortOptionText}>{SORT_LABELS[option]}</Text>
                {sortBy === option && <Check size={18} color={theme.colors.primary} />}
              </Pressable>
            ))}
          </Pressable>
        </Pressable>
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
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: theme.spacing.marginMobile,
    paddingTop: theme.spacing.stackLg,
    paddingBottom: theme.spacing.stackMd,
  },
  headerTitle: {
    ...theme.typography.headlineLg,
    color: theme.colors.onBackground,
    fontSize: 22,
  },
  headerSubtitle: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
    fontSize: 13,
  },
  filterBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.surfaceContainerLow,
    paddingHorizontal: theme.spacing.stackSm,
    paddingVertical: 8,
    borderRadius: theme.rounded.default,
    gap: 6,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
  },
  filterBtnText: {
    ...theme.typography.labelBold,
    color: theme.colors.onBackground,
    fontSize: 13,
  },
  listContent: {
    paddingHorizontal: theme.spacing.marginMobile,
    paddingBottom: 100,
  },
  summaryCard: {
    backgroundColor: theme.colors.surfaceContainerLowest,
    borderRadius: theme.rounded.lg,
    padding: theme.spacing.stackLg,
    marginBottom: theme.spacing.stackLg,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
  },
  summaryHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.stackSm,
  },
  summaryLabel: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
    fontSize: 14,
  },
  summaryValue: {
    ...theme.typography.displayCurrency,
    color: theme.colors.primary,
    fontSize: 32,
    marginTop: 4,
  },
  summaryDivider: {
    height: 1,
    backgroundColor: theme.colors.outlineVariant,
    marginVertical: theme.spacing.stackMd,
  },
  summaryStatsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  statBox: {
    flex: 1,
  },
  statLabel: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
    fontSize: 12,
  },
  statValue: {
    ...theme.typography.headlineMd,
    color: theme.colors.onBackground,
    fontSize: 18,
    marginTop: 2,
  },
  statValueDanger: {
    color: theme.colors.error,
  },
  debtCard: {
    backgroundColor: theme.colors.surfaceContainerLowest,
    borderRadius: theme.rounded.md,
    padding: theme.spacing.stackMd,
    marginBottom: theme.spacing.stackMd,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
  },
  debtCardOverdue: {
    borderColor: theme.colors.errorContainer,
    borderLeftWidth: 4,
    borderLeftColor: theme.colors.error,
  },
  cardHeader: {
    marginBottom: theme.spacing.stackMd,
  },
  customerInfoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.stackMd,
  },
  avatarImage: {
    width: 44,
    height: 44,
    borderRadius: theme.rounded.full,
  },
  avatarPlaceholder: {
    width: 44,
    height: 44,
    borderRadius: theme.rounded.full,
    backgroundColor: theme.colors.surfaceContainerHigh,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
  },
  avatarText: {
    ...theme.typography.labelBold,
    color: theme.colors.primary,
    fontSize: 16,
  },
  customerTextDetails: {
    flex: 1,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.stackSm,
  },
  customerName: {
    ...theme.typography.headlineMd,
    color: theme.colors.onBackground,
    fontSize: 17,
  },
  overdueBadge: {
    backgroundColor: theme.colors.errorContainer,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: theme.rounded.full,
  },
  overdueBadgeText: {
    ...theme.typography.labelBold,
    color: theme.colors.onErrorContainer,
    fontSize: 10,
  },
  lastPurchaseRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  lastPurchaseText: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
    fontSize: 12,
  },
  lastPurchaseTextOverdue: {
    color: theme.colors.error,
  },
  cardBody: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    borderTopWidth: 1,
    borderTopColor: theme.colors.surfaceContainer,
    paddingTop: theme.spacing.stackSm,
  },
  owedLabel: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
    fontSize: 12,
  },
  owedValue: {
    ...theme.typography.headlineLg,
    color: theme.colors.primary,
    fontSize: 20,
    marginTop: 2,
  },
  payBtn: {
    height: 44,
    backgroundColor: theme.colors.primary,
    borderRadius: theme.rounded.default,
    paddingHorizontal: theme.spacing.stackLg,
    justifyContent: 'center',
    alignItems: 'center',
  },
  payBtnText: {
    ...theme.typography.labelBold,
    color: theme.colors.onPrimary,
    fontSize: 13,
  },
  empty: {
    paddingVertical: 60,
    justifyContent: 'center',
    alignItems: 'center',
    gap: theme.spacing.stackSm,
  },
  emptyIconCircle: {
    width: 64,
    height: 64,
    borderRadius: theme.rounded.full,
    backgroundColor: theme.colors.surfaceContainerLow,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: theme.spacing.stackSm,
  },
  emptyTitle: {
    ...theme.typography.headlineMd,
    color: theme.colors.onBackground,
  },
  emptySubtext: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
    textAlign: 'center',
  },
  sortMenuBox: {
    backgroundColor: theme.colors.surfaceContainerLowest,
    borderRadius: 16,
    padding: 8,
    width: '75%',
    alignSelf: 'center',
  },
  sortMenuTitle: {
    color: theme.colors.onSurfaceVariant,
    fontSize: 12,
    fontWeight: '600',
    textTransform: 'uppercase',
    padding: 12,
  },
  sortOption: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 12,
  },
  sortOptionText: { color: theme.colors.onSurface, fontSize: 15 },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: theme.rounded.full,
    backgroundColor: theme.colors.surfaceContainerLow,
    justifyContent: 'center',
    alignItems: 'center',
  },
});