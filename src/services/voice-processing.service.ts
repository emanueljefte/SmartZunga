import { File } from 'expo-file-system';
import { and, desc, eq, isNull } from 'drizzle-orm';
import { db } from '../db/client';
import { products } from '../db/schema';
import { supabase } from './supabase.client';

export type VoiceActionType = 'venda' | 'stock' | 'despesa' | 'desconhecido';

export interface ParsedVoiceResult {
  action: VoiceActionType;
  rawText: string;
  item?: string;
  quantidade?: number;
  valor?: number;
}

/**
 * Envia o áudio gravado (expo-audio) para a Edge Function "transcribe" (Groq Whisper).
 * A chave Groq fica no servidor.
 */
export async function transcribeAudioWithGroq(uri: string): Promise<string> {
  const audioFile = new File(uri);

  const formData = new FormData();
  formData.append('file', audioFile as unknown as Blob);

  // Nomes dos produtos actuais: vão em cada pedido, sem novo deploy da função.
  const vocab = await getProductVocabulary();
  if (vocab) formData.append('prompt', vocab);

  const { data, error } = await supabase.functions.invoke('transcribe', {
    body: formData,
  });

  if (error) {
    let detail = error.message;
    const ctx = (error as { context?: Response }).context;
    if (ctx && typeof ctx.text === 'function') {
      detail = await ctx.text().catch(() => detail);
    }
    throw new Error(`Erro na transcrição: ${detail}`);
  }

  return ((data as { text?: string })?.text ?? '').trim();
}

/** Nomes dos produtos mais recentes, para o campo `prompt` do Whisper (limite ~800 caracteres). */
async function getProductVocabulary(): Promise<string> {
  try {
    const rows = await db
      .select({ name: products.name, groupName: products.groupName })
      .from(products)
      .where(and(isNull(products.deletedAt), eq(products.kind, 'venda')))
      .orderBy(desc(products.updatedAt))
      .limit(80);
    const names = rows.map((r) => (r.groupName ? `${r.groupName} ${r.name}` : r.name));
    return names.join(', ').slice(0, 800);
  } catch {
    return '';
  }
}

/**
 * Parser Local para interpretar Vendas, Entradas de Stock e Despesas
 */
export function parseVoiceIntent(text: string): ParsedVoiceResult {
  if (!text || text.trim().length === 0) {
    return { action: 'desconhecido', rawText: text };
  }

  const lower = text.toLowerCase().trim();

  let valor: number | undefined;
  const priceMatch = lower.match(/(\d+)\s*(?:kz|kwanzas|kwanza)\b/i);
  if (priceMatch) {
    valor = parseInt(priceMatch[1], 10);
  }

  if (
    lower.includes('vendi') ||
    lower.includes('venda') ||
    lower.includes('vender') ||
    lower.includes('saiu')
  ) {
    let quantidade = 1;
    const qtyMatch = lower.match(/(?:vendi|venda|vender|saiu)\s+(\d+)/i) || 
                     lower.match(/(\d+)\s*(?:caixas|caixa|pacotes|pacote|unidades|unidade|sacos|saco|garrafas|águas|aguas)/i);

    if (qtyMatch) {
      quantidade = parseInt(qtyMatch[1], 10);
    }

    if (!valor) {
      const numbers = lower.match(/\d+/g)?.map(Number) ?? [];
      const potentialPrices = numbers.filter((n) => n !== quantidade);
      if (potentialPrices.length > 0) {
        valor = potentialPrices[potentialPrices.length - 1];
      }
    }

    let item = lower
      .replace(/\b(vendi|venda|vender|saiu|caixas|caixa|pacotes|pacote|unidades|unidade|sacos|saco|kz|kwanzas|kwanza|por|de|a|\d+)\b/g, '')
      .replace(/\s+/g, ' ')
      .trim();

    return {
      action: 'venda',
      rawText: text,
      item: item || undefined,
      quantidade,
      valor,
    };
  }

  if (
    lower.includes('entrada') ||
    lower.includes('chegou') ||
    lower.includes('recebi') ||
    lower.includes('stock') ||
    lower.includes('estoque') ||
    lower.includes('comprei')
  ) {
    let quantidade = 1;
    const qtyMatch = lower.match(/(\d+)\s*(?:sacos|saco|pacotes|pacote|caixas|caixa|unidades|unidade|fardos|fardo)?/i);
    if (qtyMatch) {
      quantidade = parseInt(qtyMatch[1], 10);
    }

    let item = lower
      .replace(/\b(entrada|chegou|recebi|stock|estoque|comprei|de|para|sacos|saco|pacotes|pacote|caixas|caixa|unidades|unidade|fardos|fardo|\d+)\b/g, '')
      .replace(/\s+/g, ' ')
      .trim();

    return {
      action: 'stock',
      rawText: text,
      item: item || undefined,
      quantidade,
      valor,
    };
  }

  if (
    lower.includes('gastei') ||
    lower.includes('paguei') ||
    lower.includes('despesa') ||
    lower.includes('custo') ||
    lower.includes('pagamento')
  ) {
    if (!valor) {
      const numbers = lower.match(/\d+/g);
      if (numbers) {
        valor = parseInt(numbers[0], 10);
      }
    }

    let categoriaOuItem = lower
      .replace(/\b(gastei|paguei|despesa|custo|pagamento|kz|kwanzas|kwanza|em|de|com|no|na|\d+)\b/g, '')
      .replace(/\s+/g, ' ')
      .trim();

    return {
      action: 'despesa',
      rawText: text,
      item: categoriaOuItem ? capitalizar(categoriaOuItem) : 'Geral',
      valor,
    };
  }

  // Sem palavra-chave: o utilizador disse só o produto ("pipoca" ou "2 pipoca").
  const bare = lower.match(/^(\d+)\s+(.+)$/);
  const cleaned = (bare ? bare[2] : lower).replace(/[.,!?]+$/g, '').trim();
  return {
    action: 'desconhecido',
    rawText: text,
    item: cleaned || undefined,
    quantidade: bare ? parseInt(bare[1], 10) : undefined,
  };
}

function capitalizar(str: string): string {
  return str.charAt(0).toUpperCase() + str.slice(1);
}

// ---------- Correspondência aproximada de nomes ----------
const STOP = new Set(['de', 'da', 'do', 'das', 'dos', 'a', 'o', 'as', 'os', 'um', 'uma', 'com', 'e']);

function normalize(str: string): string[] {
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t && !STOP.has(t));
}

function levenshtein(a: string, b: string): number {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return dp[a.length][b.length];
}

/** 1 se as palavras são iguais; tolera pequenos erros de transcrição e plurais. */
function tokenScore(a: string, b: string): number {
  if (a === b) return 1;
  if (a.length >= 3 && b.length >= 3 && (a.startsWith(b) || b.startsWith(a))) return 0.85;
  const d = levenshtein(a, b);
  const max = Math.max(a.length, b.length);
  return max >= 4 && d <= (max >= 7 ? 2 : 1) ? 1 - d / max : 0;
}

/**
 * Escolhe o item cujo nome mais se parece com o que foi dito.
 * Ignora acentos, maiúsculas, "de/da/do" e tolera pequenos erros.
 * Devolve null se nada for parecido o suficiente.
 */
export function findBestMatch<T>(spoken: string, items: T[], getName: (i: T) => string): T | null {
  const said = normalize(spoken);
  if (said.length === 0) return null;
  let best: T | null = null;
  let bestScore = 0;
  for (const item of items) {
    const name = normalize(getName(item));
    if (name.length === 0) continue;
    // cada palavra dita procura a palavra mais parecida do nome
    const hit = said.reduce((sum, w) => sum + Math.max(...name.map((n) => tokenScore(w, n))), 0) / said.length;
    // e o nome não deve ficar muito por cobrir
    const cover = name.reduce((sum, n) => sum + Math.max(...said.map((w) => tokenScore(w, n))), 0) / name.length;
    const score = hit * 0.7 + cover * 0.3;
    if (score > bestScore) {
      bestScore = score;
      best = item;
    }
  }
  return bestScore >= 0.6 ? best : null;
}
