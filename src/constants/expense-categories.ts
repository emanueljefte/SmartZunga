import { Bus, Gift, HeartPulse, HelpCircle, Home, Package, Receipt, ShoppingBasket, UtensilsCrossed, Warehouse } from 'lucide-react-native';

export type ExpenseCategory = {
  key: string;
  label: string;
  icon: typeof Bus;
};

// Categorias baseadas diretamente nos gastos operacionais identificados
// no levantamento teórico (transporte/candongueiro, armazenamento,
// alimentação na rua, embalagens, taxas de bancada/municipais).
export const GASTO_CATEGORIES: ExpenseCategory[] = [
  { key: 'transporte', label: 'Transporte', icon: Bus },
  { key: 'armazenamento', label: 'Armazenamento', icon: Warehouse },
  { key: 'alimentacao', label: 'Alimentação', icon: UtensilsCrossed },
  { key: 'embalagens', label: 'Embalagens/Sacos', icon: Package },
  { key: 'taxas', label: 'Taxas', icon: Receipt },
  { key: 'outro', label: 'Outro', icon: HelpCircle },
];

export const RETIRADA_CATEGORIES: ExpenseCategory[] = [
  { key: 'alimentacao_casa', label: 'Comida de casa', icon: Home },
  { key: 'saude', label: 'Saúde', icon: HeartPulse },
  { key: 'compras', label: 'Compras pessoais', icon: ShoppingBasket },
  { key: 'outro', label: 'Outro', icon: HelpCircle },
];

export const RECOMPENSA_CATEGORIES: ExpenseCategory[] = [
  { key: 'presente', label: 'Presente', icon: Gift },
  { key: 'kixikila', label: 'Kixikila', icon: Gift },
  { key: 'outro', label: 'Outro', icon: HelpCircle },
];

export function getCategoriesForType(type: 'gasto' | 'entrada' | 'retirada_pessoal'): ExpenseCategory[] {
  if (type === 'gasto') return GASTO_CATEGORIES;
  if (type === 'retirada_pessoal') return RETIRADA_CATEGORIES;
  return RECOMPENSA_CATEGORIES;
}

export function getCategoryLabel(type: 'gasto' | 'entrada' | 'retirada_pessoal', key: string): string {
  const category = getCategoriesForType(type).find((c) => c.key === key);
  return category?.label ?? key;
}

export function getCategoryIcon(type: 'gasto' | 'entrada' | 'retirada_pessoal', key: string) {
  const category = getCategoriesForType(type).find((c) => c.key === key);
  return category?.icon ?? HelpCircle;
}