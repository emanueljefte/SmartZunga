export function shouldDeductSavings(enabled: boolean, percentage: number, profitAmount: number): boolean {
  return enabled && percentage > 0 && profitAmount > 0;
}

export function calculateDeductionAmount(percentage: number, profitAmount: number): number {
  return profitAmount * (percentage / 100);
}