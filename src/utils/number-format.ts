/** 7000 -> "7.000" (pontos, sempre). O pt-PT do telemóvel usa espaço, que depois partia o número ("7 000" lia-se 7). */
export function formatThousands(n: number): string {
  return String(Math.trunc(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/** Lê "7.000", "7 000" ou "7000" como 7000 (só dígitos). */
export function parseThousands(t: string): number {
  const d = (t || '').replace(/\D/g, '');
  return d ? parseInt(d, 10) : 0;
}
