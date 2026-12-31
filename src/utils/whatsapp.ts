import { Linking } from 'react-native';

/** Número angolano (9XXXXXXXX) → com indicativo 244, como o WhatsApp exige. */
export function toWhatsAppNumber(phone?: string | null): string | null {
  const d = (phone ?? '').replace(/\D/g, '');
  if (!d) return null;
  if (d.length === 9) return `244${d}`;
  return d;
}

/**
 * Abre o WhatsApp com a mensagem pronta. Com número abre a conversa dessa pessoa;
 * sem número abre a lista de contactos para escolher. Devolve false se não abriu.
 */
export async function openWhatsApp(phone: string | null | undefined, text: string): Promise<boolean> {
  const num = toWhatsAppNumber(phone);
  const url = `https://wa.me/${num ?? ''}?text=${encodeURIComponent(text)}`;
  try {
    await Linking.openURL(url);
    return true;
  } catch {
    return false;
  }
}

export function debtReminderText(name: string, owed: number): string {
  return `Olá ${name}, tudo bem? Passo só para lembrar que tens Kz ${owed.toLocaleString('pt-AO')} por pagar na caderneta. Obrigado!`;
}
