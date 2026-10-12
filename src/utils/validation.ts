
const ANGOLA_PHONE_REGEX = /^9\d{8}$/;

export function isValidAngolaPhone(phone: string): boolean {
  const digitsOnly = phone.replace(/\D/g, '');
  return ANGOLA_PHONE_REGEX.test(digitsOnly);
}

// Formata visualmente enquanto digita: 9XX XXX XXX
export function formatAngolaPhone(input: string): string {
  const digits = input.replace(/\D/g, '').slice(0, 9);
  if (digits.length <= 3) return digits;
  if (digits.length <= 6) return `${digits.slice(0, 3)} ${digits.slice(3)}`;
  return `${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6)}`;
}

export function isValidProductName(name: string): boolean {
  const trimmed = name.trim();
  if (trimmed.length === 0) return false;
  return !/^\d+$/.test(trimmed); // rejeita se for inteiramente dígitos
}