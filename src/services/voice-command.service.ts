type Product = { id: string; name: string; salePrice: number };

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

export function parseQuantityFromVoice(text: string): number | null {
  const match = text.match(/(\d+)/);
  return match ? parseInt(match[1], 10) : null;
}