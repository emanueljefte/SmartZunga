import { SkeletonList } from '@/src/components/SkeletonList';
import { theme } from '@/src/constants/theme';
import { db } from '@/src/db/client';
import { InvoiceRepository } from '@/src/repositories/invoice.repository';
import { router, useFocusEffect } from 'expo-router';
import { Check, ChevronRight, FileText, Filter, Plus } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import {
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View
} from 'react-native';

const invoiceRepo = new InvoiceRepository(db);

type InvoiceRow = { id: string; number: number; total: number; createdAt: Date; status: string; paymentStatus: string; customerName: string | null };
type FilterOption = 'todas' | 'pago' | 'caderneta' | 'parcial';

const FILTER_LABELS: Record<FilterOption, string> = {
  todas: 'Todas',
  pago: 'Pagas',
  caderneta: 'Em caderneta',
  parcial: 'Parciais',
};

export default function FaturasList() {
  const [invoices, setInvoices] = useState<InvoiceRow[]>([]);
  const [filter, setFilter] = useState<FilterOption>('todas');
  const [showFilterMenu, setShowFilterMenu] = useState(false);
  const [loading, setLoading] = useState(true);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      invoiceRepo.findAll().then((data) => {
        setInvoices(data);
        setLoading(false);
      });
    }, [])
  );

  const filteredInvoices = filter === 'todas'
    ? invoices
    : invoices.filter((i) => i.paymentStatus === filter);

  if (loading) {
    return (
      <View style={styles.containerHead}>
        <Text style={styles.textTitle}>Histórico de Faturas</Text>
        <SkeletonList count={6} />
      </View>
    );
  }

  if (invoices.length === 0) {
    return (
      <View style={styles.empty}>
        <View style={styles.iconCircle}>
          <FileText color={theme.colors.outline} size={36} />
        </View>
        <Text style={styles.emptyTitle}>Sem faturas registradas</Text>
        <Text style={styles.emptyText}>Ainda não emitiste nenhuma fatura no sistema.</Text>
        <Pressable
          style={styles.emptyCta}
          onPress={() => router.push('/(tabs)/faturas/novo')}
        >
          <Plus color={theme.colors.onPrimary} size={20} />
          <Text style={styles.emptyCtaText}>Emitir Primeira Fatura</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.containerHead}>
      <View style={styles.headerRow}>
        <Text style={styles.textTitle}>Histórico de Faturas</Text>
        <View style={{ width: 20 }} />
        <Pressable style={styles.filterBtn} onPress={() => setShowFilterMenu(true)}>
          <Filter size={16} color={theme.colors.onBackground} />
          <Text style={styles.filterBtnText}>{FILTER_LABELS[filter]}</Text>
        </Pressable>
      </View>

      <FlatList
        keyboardShouldPersistTaps="handled"
        style={styles.container}
        contentContainerStyle={styles.content}
        data={filteredInvoices}
        keyExtractor={(item) => item.id}
        removeClippedSubviews={true}
        maxToRenderPerBatch={10}
        windowSize={5}
        initialNumToRender={8}
        renderItem={({ item }) => (
          <Pressable
            style={styles.row}
            onPress={() => router.push(`/(tabs)/faturas/${item.id}`)}
          >
            <View style={styles.rowLeft}>
              <Text style={styles.rowNumber}>Fatura #{item.number}</Text>
              <Text style={styles.rowDate}>
                {item.customerName ?? 'Venda avulsa'} · {new Date(item.createdAt).toLocaleDateString('pt-AO', { day: '2-digit', month: 'short' })}
              </Text>
            </View>

            <View style={styles.rowRight}>
              <Text style={styles.rowTotal}>{item.total.toLocaleString('pt-AO')} Kz</Text>
              <ChevronRight size={18} color={theme.colors.outline} />
            </View>
          </Pressable>
        )}
      />

      {/* Botão Flutuante (FAB) Fat-Finger para criar nova fatura */}
      <Pressable style={styles.fab} onPress={() => router.push('/(tabs)/faturas/novo')}>
        <Plus color={theme.colors.onPrimary} size={24} />
        <Text style={styles.ctaButtonText}>Registar Venda</Text>
      </Pressable>

      <Modal visible={showFilterMenu} transparent animationType="fade">
        <Pressable style={styles.modalOverlay} onPress={() => setShowFilterMenu(false)}>
          <Pressable style={styles.filterMenuBox} onPress={() => { }}>
            <Text style={styles.filterMenuTitle}>Filtrar por</Text>
            {(Object.keys(FILTER_LABELS) as FilterOption[]).map((option) => (
              <Pressable
                key={option}
                style={styles.filterOption}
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
  },
  filterBtn: { flexDirection: 'row', gap: 6, alignItems: 'center', backgroundColor: theme.colors.surfaceContainerLow, borderRadius: 20, paddingVertical: 8, paddingHorizontal: 14, },
  filterBtnText: { color: theme.colors.onBackground, fontSize: 13, fontWeight: '600' },
  filterMenuBox: { backgroundColor: theme.colors.surfaceContainerLowest, borderRadius: 16, padding: 8, width: '75%', alignSelf: 'center' },
  filterMenuTitle: { color: theme.colors.onSurfaceVariant, fontSize: 12, fontWeight: '600', textTransform: 'uppercase', padding: 12 },
  filterOption: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 14, paddingHorizontal: 12 },
  filterOptionText: { color: theme.colors.onSurface, fontSize: 15 },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: theme.colors.background,
  },
  textTitle: {
    color: theme.colors.onBackground,
    fontSize: 22,
    fontWeight: '700',
  },
  container: {
    flex: 1,
  },
  content: {
    paddingHorizontal: theme.spacing.marginMobile,
    paddingBottom: 100,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-evenly',
    gap: theme.spacing.stackSm,
    paddingTop: 40,
    paddingBottom: 12,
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
  },
  rowLeft: {
    gap: 2,
  },
  rowNumber: {
    ...theme.typography.labelBold,
    color: theme.colors.onBackground,
    fontSize: 16,
  },
  rowDate: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
    fontSize: 13,
  },
  rowRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.stackSm,
  },
  rowTotal: {
    ...theme.typography.headlineMd,
    color: theme.colors.primary,
    fontSize: 16,
  },
  empty: {
    flex: 1,
    backgroundColor: theme.colors.background,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: theme.spacing.marginMobile,
    gap: theme.spacing.stackSm,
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
  },
  emptyText: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
    textAlign: 'center',
    marginBottom: theme.spacing.stackMd,
  },
  emptyCta: {
    height: 56,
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
    bottom: theme.spacing.stackLg,
    right: theme.spacing.marginMobile,
    height: 56,
    borderRadius: theme.rounded.full,
    backgroundColor: theme.colors.primary,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 5,
    paddingHorizontal: 12
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaButtonText: {
    ...theme.typography.mobileAction,
    color: theme.colors.onPrimary,
  },
});