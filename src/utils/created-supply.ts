/**
 * "returnTo" dos insumos/complementos: a tela "Novo insumo" deixa aqui o que
 * acabou de criar, e o ecrã que a abriu (Novo produto) apanha-o ao voltar.
 */
export type CreatedSupply = { id: string; name: string; kind: 'insumo' | 'complemento' };

let last: CreatedSupply | null = null;

export function setCreatedSupply(s: CreatedSupply) {
  last = s;
}

/** Devolve (e esquece) o último criado do tipo pedido. */
export function consumeCreatedSupply(kind: CreatedSupply['kind']): CreatedSupply | null {
  if (last && last.kind === kind) {
    const c = last;
    last = null;
    return c;
  }
  return null;
}

let formInProgress = false;
/** Chamado antes de abrir "Novo insumo" a partir do Novo produto: ao voltar, o formulário não reinicia. */
export function markFormInProgress() {
  formInProgress = true;
}
export function consumeFormInProgress() {
  const v = formInProgress;
  formInProgress = false;
  return v;
}
