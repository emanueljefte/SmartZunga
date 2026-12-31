type Mov = { type?: string | null; reason?: string | null; reasonCategory?: string | null };

/** Nome amigável de um movimento de stock para o histórico. */
export function movementLabel(m: Mov): { title: string; detail?: string } {
  const reason = m.reason?.trim() ?? '';

  // Anulações (formato novo e legado "Anulação - Fatura #N: motivo")
  const cancel = reason.match(/^(?:Venda anulada|Anulação)\s*[-—·]?\s*Fatura\s*#(\d+)\s*[:·-]?\s*(.*)$/i);
  if (cancel) {
    return { title: `Venda anulada · Fatura #${cancel[1]}`, detail: cancel[2] || undefined };
  }

  if (reason.toLowerCase() === 'venda') return { title: 'Venda' };
  if (reason) return { title: reason };

  switch (m.reasonCategory) {
    case 'compra': return { title: 'Compra de stock' };
    case 'perda': return { title: 'Perda / estragado' };
    case 'ajuste': return { title: 'Ajuste de stock' };
    case 'producao': return { title: 'Produção' };
  }
  return { title: m.type === 'entrada' ? 'Entrada' : 'Saída' };
}
