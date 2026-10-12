import { calculatePaymentStatus } from '../src/domain/payment-status';

describe('calculatePaymentStatus — cobertura de caminhos de decisão', () => {
  it('devolve "pago" quando valor pago cobre o total', () => {
    expect(calculatePaymentStatus(1000, 1000)).toBe('pago');
  });

  it('devolve "pago" quando valor pago excede o total', () => {
    expect(calculatePaymentStatus(1000, 1200)).toBe('pago');
  });

  it('devolve "parcial" quando valor pago é positivo mas inferior ao total', () => {
    expect(calculatePaymentStatus(1000, 400)).toBe('parcial');
  });

  it('devolve "caderneta" quando nada foi pago', () => {
    expect(calculatePaymentStatus(1000, 0)).toBe('caderneta');
  });
});