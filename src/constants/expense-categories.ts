// constants/expense-categories.ts (reescrito)

import {
  Bus,
  Droplet,
  Gift,
  GraduationCap,
  HandCoins,
  HeartPulse,
  HelpCircle,
  Home,
  Package,
  PiggyBank,
  Receipt,
  RotateCcw,
  ShoppingBag,
  Users,
  Warehouse,
} from "lucide-react-native";

export type ExpenseType = "gasto" | "extra" | "retirada_pessoal";

export type ExpenseCategory = {
  key: string;
  label: string;
  icon: React.ElementType;
};

// Categoria "kixikila" REMOVIDA de propósito: kixikilas geridas dentro
// do app já entram sozinhas via módulo Kixikila (registerPayoutReceived),
// com o nome do grupo certo na descrição. Esta lista aqui é só para
// registo manual do que o app não sabe automaticamente.
export const CATEGORIES_BY_TYPE: Record<ExpenseType, ExpenseCategory[]> = {
  gasto: [
    { key: "stock", label: "Comprei Mercadoria", icon: ShoppingBag },
    { key: "frete_compra", label: "Transporte da compra", icon: Bus },
    { key: "custo_compra", label: "Outros gastos da compra", icon: Package },
    { key: "transporte", label: "Transporte (outros)", icon: Bus },
    { key: "armazem", label: "Guardar Mercadoria", icon: Warehouse },
    { key: "alimentacao", label: "Comida e Água", icon: Droplet },
    { key: "saude", label: "Saúde do Negócio", icon: HeartPulse }, // ex: taxa sanitária, licença
    { key: "quota_kixikila", label: "Quota da Kixikila", icon: PiggyBank },
    { key: "taxas", label: "Taxas e Multas", icon: Receipt },
    { key: "outro", label: "Outro Gasto", icon: HelpCircle },
  ],
  retirada_pessoal: [
    { key: "casa", label: "Comida de Casa", icon: Home },
    { key: "saude_pessoal", label: "Saúde da Família", icon: HeartPulse },
    { key: "escola", label: "Escola dos Filhos", icon: GraduationCap },
    { key: "familia", label: "Ajudar Família", icon: Users },
    { key: "outro", label: "Outro", icon: HelpCircle },
  ],
  extra: [
    { key: "presente", label: "Presente que Recebi", icon: Gift },
    {
      key: "kixikila_externa",
      label: "Kixikila de Fora do App",
      icon: PiggyBank,
    },
    {
      key: "emprestimo_recebido",
      label: "Empréstimo Recebido",
      icon: HandCoins,
    },
    { key: "reembolso", label: "Reembolso", icon: RotateCcw },
    { key: "venda_bem_pessoal", label: "Venda de Bem Pessoal", icon: Package },
    { key: "outro", label: "Outra Entrada", icon: HelpCircle },
  ],
};

/** Categorias criadas sozinhas pela app (compras e levas): não aparecem no registo manual. */
export const AUTO_CATEGORIES = ["frete_compra", "custo_compra"];

export function getCategoryLabel(type: ExpenseType, key: string): string {
  return CATEGORIES_BY_TYPE[type].find((c) => c.key === key)?.label ?? key;
}

export function getCategoryIcon(
  type: ExpenseType,
  key: string,
): React.ElementType {
  return (
    CATEGORIES_BY_TYPE[type].find((c) => c.key === key)?.icon ?? HelpCircle
  );
}

export const TYPE_LABELS: Record<ExpenseType, string> = {
  gasto: "Gasto do Negócio",
  retirada_pessoal: "Para Casa",
  extra: "Entradas",
};

export const CATEGORY_COLORS: Record<string, string> = {
  stock: "#8D6E63",
  frete_compra: "#FF8A65",
  custo_compra: "#A1887F",
  transporte: "#FF8A65",
  armazem: "#A1887F",
  alimentacao: "#FFB74D",
  quota_kixikila: "#4DB6AC",
  saude: "#E57373",
  taxas: "#90A4AE",
  outro: "#B0BEC5",
};
