type Product = { id: string; name: string; salePrice: number };

// Parsing simples: primeiro número encontrado = quantidade, resto = nome
// a comparar por inclusão parcial (fuzzy básico, sem lib externa).
// Ex: "dois arroz" ainda não resolve número por extenso — só dígitos por agora.
export function parseVoiceCommand(text: string, products: Product[]): { product: Product; quantity: number } | null {
  const normalized = text.toLowerCase().trim();
  const match = normalized.match(/(\d+)/);
  const quantity = match ? parseInt(match[1], 10) : 1;
  const nameOnly = normalized.replace(/\d+/g, '').trim();

  const found = products.find((p) => {
    const productName = p.name.toLowerCase();
    return productName.includes(nameOnly) || nameOnly.includes(productName);
  });

  return found ? { product: found, quantity } : null;
}