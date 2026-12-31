import { theme } from '@/src/constants/theme';
import { getUnitSuffix } from '@/src/constants/unit-labels';
import {
  getBatchReport,
  getCadernetaReport,
  getCashSummary,
  getCustomerReport,
  getInvoiceCounts,
  getSavingsReport,
  getSupplierReport,
  getSuppliesReport,
  type ReportFilterOptions,
} from '@/src/repositories/reports.repository';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

type Data = {
  invoices: Awaited<ReturnType<typeof getInvoiceCounts>>;
  caderneta: Awaited<ReturnType<typeof getCadernetaReport>>;
  savings: Awaited<ReturnType<typeof getSavingsReport>>;
  suppliers: Awaited<ReturnType<typeof getSupplierReport>>;
  customers: Awaited<ReturnType<typeof getCustomerReport>>;
  supplies: Awaited<ReturnType<typeof getSuppliesReport>>;
  batches: Awaited<ReturnType<typeof getBatchReport>>;
  cash: Awaited<ReturnType<typeof getCashSummary>>;
};

const kz = (n: number) => `${Math.round(n).toLocaleString('pt-AO')} Kz`;
const day = (sec: number) => new Date((sec > 2000000000 ? sec / 1000 : sec) * 1000).toLocaleDateString('pt-AO', { day: '2-digit', month: 'short' });

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <View style={styles.row}>
      <Text style={styles.label}>{label}</Text>
      <Text style={[styles.value, strong && styles.strong]}>{value}</Text>
    </View>
  );
}

// Secções extra do relatório: faturas, caderneta, poupança, fornecedores, clientes e insumos.
export function ReportExtras({ filter }: { filter: ReportFilterOptions }) {
  const [data, setData] = useState<Data | null>(null);
  const key = `${filter.period}:${(filter.date ?? new Date()).getTime()}`;

  useEffect(() => {
    let alive = true;
    Promise.all([
      getInvoiceCounts(filter),
      getCadernetaReport(filter),
      getSavingsReport(filter),
      getSupplierReport(filter),
      getCustomerReport(filter),
      getSuppliesReport(filter),
      getBatchReport(filter),
      getCashSummary(filter),
    ]).then(([invoices, caderneta, savings, suppliers, customers, supplies, batches, cash]) => {
      if (alive) setData({ invoices, caderneta, savings, suppliers, customers, supplies, batches, cash });
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  if (!data) return null;
  const { invoices, caderneta, savings, suppliers, customers, supplies, batches, cash } = data;
  const usedSupplies = supplies.filter((s) => s.usedQty > 0 || s.boughtQty > 0 || s.remaining > 0);

  return (
    <>
      <Text style={styles.section}>Caixa e Lucro</Text>
      <View style={styles.card}>
        <Row label="Entrou (vendas recebidas)" value={kz(cash.cashIn)} strong />
        <Row label="Saiu em mercadoria e insumos" value={`− ${kz(cash.boughtGoods)}`} />
        <Row label="Saiu em gastos do negócio" value={`− ${kz(cash.businessExpenses)}`} />
        {cash.withdrawn > 0 && <Row label="Levaste para casa" value={`− ${kz(cash.withdrawn)}`} />}
        <Row label="Ficou no caixa" value={kz(cash.cashLeft)} strong />
        <Text style={styles.sub}>Lucro (vendas − custo do que vendeste − gastos): {kz(cash.profit)}. É diferente do caixa porque a mercadoria comprada e ainda por vender não é perda.</Text>
      </View>

      {batches.length > 0 && (
        <>
          <Text style={styles.section}>Levas</Text>
          <View style={styles.card}>
            {batches.map((b) => (
              <View key={b.id} style={{ marginBottom: 8 }}>
                <Row
                  label={`${b.productName} · ${b.days} ${b.days === 1 ? 'dia' : 'dias'}${b.status === 'aberta' ? ' · aberta' : ''}`}
                  value={`${b.profit >= 0 ? '+' : '−'}${kz(Math.abs(b.profit))}`}
                  strong
                />
                <Text style={styles.sub}>Gastou {kz(b.totalCost)} · vendeu {kz(b.salesTotal)}</Text>
              </View>
            ))}
          </View>
        </>
      )}

      <Text style={styles.section}>Faturas</Text>
      <View style={styles.card}>
        <Row label="Emitidas" value={String(invoices.issued)} strong />
        <Row label="Anuladas" value={`${invoices.cancelled}${invoices.cancelled ? ` (${kz(invoices.cancelledValue)})` : ''}`} />
        <Row label="Pagas na hora" value={String(invoices.paidUpfront)} />
        <Row label="Pela caderneta" value={String(invoices.onCaderneta)} />
      </View>

      <Text style={styles.section}>Caderneta</Text>
      <View style={styles.card}>
        <Row label="Total a receber" value={kz(caderneta.totalOwed)} strong />
        <Row label="Clientes a dever" value={String(caderneta.debtorCount)} />
        <Row label="Recebido neste período" value={`${kz(caderneta.receivedInPeriod)} (${caderneta.paymentsInPeriod} pag.)`} />
        {caderneta.customerCreditHeld > 0 && <Row label="Troco guardado de clientes" value={kz(caderneta.customerCreditHeld)} />}
        {caderneta.oldestDebtors.length > 0 && <Text style={styles.sub}>Há mais tempo a dever</Text>}
        {caderneta.oldestDebtors.map((d) => (
          <Row key={d.customerId ?? d.name} label={`${d.name} · ${d.daysOpen} dias`} value={kz(d.owed)} />
        ))}
      </View>

      <Text style={styles.section}>Poupança</Text>
      <View style={styles.card}>
        <Row label="Saldo atual" value={kz(savings.balance)} strong />
        <Row label="Guardado no período" value={`${kz(savings.deposited)}${savings.depositedAuto ? ` (auto ${kz(savings.depositedAuto)})` : ''}`} />
        <Row label="Levantado no período" value={`${kz(savings.withdrawn)} (${savings.withdrawals}×)`} />
      </View>

      <Text style={styles.section}>Fornecedores</Text>
      <View style={styles.card}>
        {suppliers.length === 0 ? (
          <Text style={styles.sub}>Sem reposições de stock neste período.</Text>
        ) : (
          suppliers.map((s) => (
            <Row
              key={s.supplierId ?? 'none'}
              label={`${s.name} · ${s.restocks} ${s.restocks === 1 ? 'reposição' : 'reposições'} · últ. ${day(s.lastDate)}`}
              value={kz(s.spent)}
            />
          ))
        )}
      </View>

      <Text style={styles.section}>Clientes</Text>
      <View style={styles.card}>
        <Row label="Clientes que compraram" value={String(customers.activeCustomers)} strong />
        {customers.top.map((c) => (
          <Row key={c.customerId ?? c.name} label={`${c.name} · ${c.purchases} compra(s)`} value={kz(c.spent)} />
        ))}
        {customers.walkIn.purchases > 0 && (
          <Row label={`Vendas avulsas (sem cliente) · ${customers.walkIn.purchases} venda(s)`} value={kz(customers.walkIn.spent)} />
        )}
      </View>

      {usedSupplies.length > 0 && (
        <>
          <Text style={styles.section}>Insumos</Text>
          <View style={styles.card}>
            {usedSupplies.map((s) => (
              <View key={s.id} style={{ marginBottom: 6 }}>
                <Row label={s.name} value={`restam ${Math.round(s.remaining * 100) / 100} ${getUnitSuffix(s.unit, s.remaining)}`} strong />
                <Text style={styles.sub}>
                  Comprado {Math.round(s.boughtQty * 100) / 100} ({kz(s.boughtSpent)}) · usado {Math.round(s.usedQty * 100) / 100} · custo médio {kz(s.avgCost)}
                </Text>
              </View>
            ))}
          </View>
        </>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  section: { fontSize: 16, fontWeight: '700', color: theme.colors.onBackground, marginTop: 24, marginBottom: 10 },
  card: {
    backgroundColor: theme.colors.surfaceContainerLowest,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
    gap: 8,
  },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  label: { flex: 1, fontSize: 13, color: theme.colors.onSurfaceVariant },
  value: { fontSize: 13, fontWeight: '600', color: theme.colors.onSurface, maxWidth: '55%', textAlign: 'right' },
  strong: { fontWeight: '800', fontSize: 14 },
  sub: { fontSize: 12, color: theme.colors.onSurfaceVariant },
});
