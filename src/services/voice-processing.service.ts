import { File } from 'expo-file-system';

export type VoiceActionType = 'venda' | 'stock' | 'despesa' | 'desconhecido';

export interface ParsedVoiceResult {
  action: VoiceActionType;
  rawText: string;
  item?: string;
  quantidade?: number;
  valor?: number;
}

/**
 * Envia o áudio gravado (obtido via expo-audio) para a API Whisper da Groq Cloud
 */
export async function transcribeAudioWithGroq(uri: string): Promise<string> {
  const apiKey = process.env.EXPO_PUBLIC_GROQ_API_KEY;

  if (!apiKey) {
    throw new Error('EXPO_PUBLIC_GROQ_API_KEY não está configurada no .env');
  }

  // 1. Instancia o objeto File nativo a partir da URI do expo-audio
  const audioFile = new File(uri);

  const formData = new FormData();

  // 2. Anexa diretamente o objeto File gerado pelo FileSystem do Expo
  formData.append('file', audioFile as unknown as Blob);
  formData.append('model', 'whisper-large-v3');
  formData.append('language', 'pt');

  const response = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
    },
    body: formData,
  });

  if (!response.ok) {
    const errorData = await response.text();
    throw new Error(`Erro no Whisper Groq (${response.status}): ${errorData}`);
  }

  const data = await response.json();
  return (data.text ?? '').trim();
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

  return {
    action: 'desconhecido',
    rawText: text,
  };
}

function capitalizar(str: string): string {
  return str.charAt(0).toUpperCase() + str.slice(1);
}