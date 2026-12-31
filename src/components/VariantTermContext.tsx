import { getVariantTerm, termText, VariantTerm } from '@/src/constants/variant-terms';
import { createContext, ReactNode, useContext, useMemo } from 'react';

const Ctx = createContext<VariantTerm>(getVariantTerm(null));

/** Define como se chamam as variedades (sabor, cor, modelo…) para tudo o que estiver lá dentro. */
export function VariantTermProvider({ categoryName, children }: { categoryName?: string | null; children: ReactNode }) {
  const term = useMemo(() => getVariantTerm(categoryName), [categoryName]);
  return <Ctx.Provider value={term}>{children}</Ctx.Provider>;
}

export function useVariantTerm() {
  const t = useContext(Ctx);
  return useMemo(() => termText(t), [t]);
}
