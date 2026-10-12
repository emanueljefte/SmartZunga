import { SkeletonList } from '@/src/components/SkeletonList';
import { theme } from '@/src/constants/theme';
import { db } from '@/src/db/client';
import { InvoiceRepository } from '@/src/repositories/invoice.repository';
import { router, useFocusEffect } from 'expo-router';
import { Check, ChevronRight, FileText, Filter, Plus } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const invoiceRepo = new InvoiceRepository(db);

type InvoiceRow = { 
  id: string; 
  number: number; 
  total: number; 
  createdAt: Date; 
  status: string; 
  paymentStatus: string; 
  customerName: string | null 
};

type FilterOption = 'todas' | 'pago' | 'caderneta' | 'parcial';

const FILTER_LABELS: Record<FilterOption, string> = {
  todas: 'Todas',
  pago: 'Pagas',
  caderneta: 'Em caderneta',
  parcial: 'Parciais',
};

const PAYMENT_STATUS_CONFIG: Record<string, { label: string; bg: string; color: string }> = {
  pago: { label: 'Pago', bg: '#E6F4EA', color: '#137333' },
  caderneta: { label: 'Caderneta', bg: '#FEF7E0', color: '#B06000' },
  parcial: { label: 'Parcial', bg: '#E8F0FE', color: '#1A73E8' },
};

const PAGE_SIZE = 15;

export default function FaturasList() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  
  // Responsividade
  const isSmallScreen = width < 360;
  const isTablet = width >= 768;
  const contentMaxWidth = isTablet ? 720 : '100%';

  const [invoices, setInvoices] = useState<InvoiceRow[]>([]);
  const [filter, setFilter] = useState<FilterOption>('todas');
  const [showFilterMenu, setShowFilterMenu] = useState(false);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let isActive = true;

      async function init() {
        setLoading(true);
        try {
          const data = await invoiceRepo.findAllActive(PAGE_SIZE, 0);
          if (isActive) {
            setInvoices(data);
            setHasMore(data.length === PAGE_SIZE);
            setPage(0);
          }
        } catch (error) {
          console.error('Erro ao carregar faturas iniciais:', error);
        } finally {
          if (isActive) setLoading(false);
        }
      }

      init();

      return () => {
        isActive = false;
      };
    }, [])
  );

  async function loadMore() {
    if (!hasMore || isLoadingMore || loading) return;
    
    setIsLoadingMore(true);
    const nextPage = page + 1;
    
    try {
      const data = await invoiceRepo.findAllActive(PAGE_SIZE, nextPage * PAGE_SIZE);
      setHasMore(data.length === PAGE_SIZE);
      setInvoices((prev) => [...prev, ...data]);
      setPage(nextPage);
    } catch (error) {
      console.error('Erro ao carregar mais faturas:', error);
    } finally {
      setIsLoadingMore(false);
    }
  }

  const filteredInvoices = filter === 'todas'
    ? invoices
    : invoices.filter((i) => i.paymentStatus === filter);

  if (loading) {
    return (
      <View style={[styles.containerHead, { paddingTop: insets.top }]}>
        <View style={[styles.wrapper, { maxWidth: contentMaxWidth }]}>
          <View style={styles.headerRow}>
            <Text style={styles.textTitle}>Histórico de Faturas</Text>
          </View>
          <SkeletonList count={6} />
        </View>
      </View>
    );
  }

  if (invoices.length === 0) {
    return (
      <View style={[styles.empty, { paddingTop: insets.top }]}>
        <View style={styles.iconCircle}>
          <FileText color={theme.colors.outline} size={36} />
        </View>
        <Text style={styles.emptyTitle}>Sem faturas registadas</Text>
        <Text style={styles.emptyText}>Ainda não emitiste nenhuma fatura no sistema.</Text>
        <Pressable
          style={({ pressed }) => [styles.emptyCta, pressed && styles.pressed]}
          onPress={() => router.push('/(tabs)/faturas/novo')}
        >
          <Plus color={theme.colors.onPrimary} size={20} />
          <Text style={styles.emptyCtaText}>Emitir Primeira Fatura</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={[styles.containerHead, { paddingTop: insets.top }]}>
      <View style={[styles.wrapper, { maxWidth: contentMaxWidth }]}>
        {/* Cabeçalho Responsivo */}
        <View style={styles.headerRow}>
          <Text style={[styles.textTitle, isSmallScreen && { fontSize: 18 }]}>
            Histórico de Faturas
          </Text>
          <Pressable 
            style={({ pressed }) => [styles.filterBtn, pressed && styles.pressed]} 
            onPress={() => setShowFilterMenu(true)}
          >
            <Filter size={16} color={theme.colors.onBackground} />
            <Text style={styles.filterBtnText}>{FILTER_LABELS[filter]}</Text>
          </Pressable>
        </View>

        {/* Lista de Faturas */}
        <FlatList
          keyboardShouldPersistTaps="handled"
          style={styles.container}
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 100 }]}
          data={filteredInvoices}
          onEndReached={loadMore}
          onEndReachedThreshold={0.5}
          keyExtractor={(item) => item.id}
          removeClippedSubviews={true}
          maxToRenderPerBatch={10}
          windowSize={5}
          initialNumToRender={8}
          ListFooterComponent={
            isLoadingMore ? (
              <ActivityIndicator style={{ marginVertical: theme.spacing.stackLg }} color={theme.colors.primary} />
            ) : (
              <View style={{ height: theme.spacing.stackLg }} />
            )
          }
          renderItem={({ item }) => {
            const statusConfig = PAYMENT_STATUS_CONFIG[item.paymentStatus] ?? PAYMENT_STATUS_CONFIG.pago;

            return (
              <Pressable
                style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
                onPress={() => router.push(`/(tabs)/faturas/${item.id}`)}
              >
                <View style={styles.rowLeft}>
                  <View style={styles.titleWithBadge}>
                    <Text style={styles.rowNumber}>Fatura #{item.number}</Text>
                    {/* Badge visual do estado */}
                    <View style={[styles.badge, { backgroundColor: statusConfig.bg }]}>
                      <Text style={[styles.badgeText, { color: statusConfig.color }]}>
                        {statusConfig.label}
                      </Text>
                    </View>
                  </View>
                  
                  <Text style={styles.rowDate} numberOfLines={1}>
                    {item.customerName ?? 'Venda avulsa'} · {new Date(item.createdAt).toLocaleDateString('pt-AO', { day: '2-digit', month: 'short' })}
                  </Text>
                </View>

                <View style={styles.rowRight}>
                  <Text style={[styles.rowTotal, isSmallScreen && { fontSize: 14 }]}>
                    {item.total.toLocaleString('pt-AO')} Kz
                  </Text>
                  <ChevronRight size={18} color={theme.colors.outline} />
                </View>
              </Pressable>
            );
          }}
        />
      </View>

      {/* Botão Flutuante (FAB) */}
      <Pressable 
        style={({ pressed }) => [
          styles.fab, 
          { bottom: insets.bottom + theme.spacing.stackLg },
          isTablet && { right: (width - 720) / 2 + theme.spacing.marginMobile },
          pressed && styles.pressed,
        ]} 
        onPress={() => router.push('/(tabs)/faturas/novo')}
      >
        <Plus color={theme.colors.onPrimary} size={24} />
        {!isSmallScreen && <Text style={styles.ctaButtonText}>Registar Venda</Text>}
      </Pressable>

      {/* Modal de Filtro Adaptativo */}
      <Modal visible={showFilterMenu} transparent animationType="fade">
        <Pressable style={styles.modalOverlay} onPress={() => setShowFilterMenu(false)}>
          <Pressable 
            style={[styles.filterMenuBox, { width: isTablet ? 380 : '82%' }]} 
            onPress={(e) => e.stopPropagation()}
          >
            <Text style={styles.filterMenuTitle}>Filtrar por</Text>
            {(Object.keys(FILTER_LABELS) as FilterOption[]).map((option) => (
              <Pressable
                key={option}
                style={({ pressed }) => [styles.filterOption, pressed && styles.pressed]}
                onPress={() => { setFilter(option); setShowFilterMenu(false); }}
              >
                <Text style={styles.filterOptionText}>{FILTER_LABELS[option]}</Text>
                {filter === option && <Check size={18} color={theme.colors.primary} />}
              </Pressable>
            ))}
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  containerHead: {
    flex: 1,
    backgroundColor: theme.colors.background,
    alignItems: 'center',
  },
  wrapper: {
    flex: 1,
    width: '100%',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: theme.spacing.marginMobile,
    paddingVertical: theme.spacing.stackMd,
  },
  textTitle: {
    ...theme.typography.headlineMd,
    color: theme.colors.onBackground,
  },
  filterBtn: { 
    flexDirection: 'row', 
    gap: 6, 
    alignItems: 'center', 
    backgroundColor: theme.colors.surfaceContainerLow, 
    borderRadius: theme.rounded.full, 
    paddingVertical: 8, 
    paddingHorizontal: 14, 
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
  },
  filterBtnText: { 
    color: theme.colors.onBackground, 
    ...theme.typography.labelBold 
  },
  container: {
    flex: 1,
  },
  content: {
    paddingHorizontal: theme.spacing.marginMobile,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: theme.colors.surfaceContainerLowest,
    padding: theme.spacing.stackMd,
    borderRadius: theme.rounded.default,
    marginBottom: theme.spacing.stackSm,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
    // Sombra subtil
    elevation: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
  },
  rowPressed: {
    opacity: 0.7,
    backgroundColor: theme.colors.surfaceContainerLow,
  },
  rowLeft: {
    gap: 4,
    flex: 1,
    marginRight: 8,
  },
  titleWithBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  rowNumber: {
    ...theme.typography.labelBold,
    color: theme.colors.onBackground,
    fontSize: 15,
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: theme.rounded.full,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  rowDate: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
    fontSize: 13,
  },
  rowRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  rowTotal: {
    ...theme.typography.headlineMd,
    color: theme.colors.primary,
    fontSize: 15,
    fontWeight: '700',
  },
  empty: {
    flex: 1,
    backgroundColor: theme.colors.background,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: theme.spacing.marginMobile,
  },
  iconCircle: {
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
    marginBottom: theme.spacing.stackSm,
  },
  emptyText: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
    textAlign: 'center',
    marginBottom: theme.spacing.stackLg,
  },
  emptyCta: {
    height: 52,
    backgroundColor: theme.colors.primary,
    borderRadius: theme.rounded.full,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: theme.spacing.stackLg,
    gap: theme.spacing.stackSm,
  },
  emptyCtaText: {
    ...theme.typography.mobileAction,
    color: theme.colors.onPrimary,
  },
  fab: {
    position: 'absolute',
    right: theme.spacing.marginMobile,
    height: 52,
    borderRadius: theme.rounded.full,
    backgroundColor: theme.colors.primary,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
    paddingHorizontal: 20,
    gap: 8,
  },
  ctaButtonText: {
    ...theme.typography.mobileAction,
    color: theme.colors.onPrimary,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterMenuBox: { 
    backgroundColor: theme.colors.surfaceContainerLowest, 
    borderRadius: theme.rounded.lg, 
    padding: theme.spacing.stackSm, 
    elevation: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.15,
    shadowRadius: 10,
  },
  filterMenuTitle: { 
    color: theme.colors.onSurfaceVariant, 
    fontSize: 12, 
    fontWeight: '600', 
    textTransform: 'uppercase', 
    padding: theme.spacing.stackMd 
  },
  filterOption: { 
    flexDirection: 'row', 
    justifyContent: 'space-between', 
    alignItems: 'center', 
    paddingVertical: 14, 
    paddingHorizontal: theme.spacing.stackMd,
    borderRadius: theme.rounded.default,
  },
  filterOptionText: { 
    color: theme.colors.onSurface, 
    ...theme.typography.bodyMd 
  },
  pressed: {
    opacity: 0.75,
  },
});