export type PaymentStatus = 'pago' | 'caderneta' | 'parcial';

export function calculatePaymentStatus(total: number, paidAmount: number): PaymentStatus {
  if (paidAmount >= total) return 'pago';
  if (paidAmount > 0) return 'parcial';
  return 'caderneta';
}