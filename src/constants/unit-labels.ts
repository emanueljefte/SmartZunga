export function getPriceLabel(unit: string): string {
  switch (unit) {
    case 'kg': return 'Preço por Kg';
    case 'litro': return 'Preço por Litro';
    case 'pacote': return 'Preço por Pacote';
    default: return 'Preço por Unidade';
  }
}

export function getUnitSuffix(unit: string, quantity: number): string {
  if (unit === 'kg') return 'kg';
  if (unit === 'litro') return quantity === 1 ? 'litro' : 'litros';
  if (unit === 'pacote') return quantity === 1 ? 'pacote' : 'pacotes';
  return quantity === 1 ? 'unidade' : 'unidades';
}