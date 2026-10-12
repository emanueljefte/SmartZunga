import { calculateDeductionAmount, shouldDeductSavings } from '../src/domain/savings-deduction';

describe('shouldDeductSavings — combinação de condições', () => {
  it('não deduz quando desativado', () => {
    expect(shouldDeductSavings(false, 10, 1000)).toBe(false);
  });

  it('não deduz quando percentagem é zero', () => {
    expect(shouldDeductSavings(true, 0, 1000)).toBe(false);
  });

  it('não deduz quando lucro é zero ou negativo', () => {
    expect(shouldDeductSavings(true, 10, 0)).toBe(false);
    expect(shouldDeductSavings(true, 10, -50)).toBe(false);
  });

  it('deduz quando todas as condições são satisfeitas', () => {
    expect(shouldDeductSavings(true, 10, 1000)).toBe(true);
  });
});

describe('calculateDeductionAmount', () => {
  it('calcula 10% de 1000 corretamente', () => {
    expect(calculateDeductionAmount(10, 1000)).toBe(100);
  });
});