/**
 * Como se chama cada "variedade" de um produto, conforme a categoria:
 * Alimentação/Bebidas → sabor, Higiene → tipo, Vestuário → cor,
 * Utensílios domésticos → modelo, Outro (e categorias criadas por ti) → variedade.
 */
export type VariantTerm = {
  one: string;
  many: string;
  gender: 'm' | 'f';
  /** Exemplo para o campo de nome. */
  example: string;
  /** Exemplo do produto que agrupa as variedades. */
  family: string;
};

const SABOR: VariantTerm = { one: 'sabor', many: 'sabores', gender: 'm', example: 'Laranja', family: 'Gasosa' };
const TIPO: VariantTerm = { one: 'tipo', many: 'tipos', gender: 'm', example: 'Glicerina', family: 'Sabonete' };
const COR: VariantTerm = { one: 'cor', many: 'cores', gender: 'f', example: 'Azul', family: 'Camisola' };
const MODELO: VariantTerm = { one: 'modelo', many: 'modelos', gender: 'm', example: 'Grande', family: 'Prato' };
const VARIEDADE: VariantTerm = { one: 'variedade', many: 'variedades', gender: 'f', example: 'Tipo A', family: 'Produto' };

const BY_CATEGORY: Record<string, VariantTerm> = {
  alimentacao: SABOR,
  bebidas: SABOR,
  higiene: TIPO,
  vestuario: COR,
  'utensilios domesticos': MODELO,
  outro: VARIEDADE,
};

const normalize = (s: string) =>
  s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();

export function getVariantTerm(categoryName?: string | null): VariantTerm {
  if (!categoryName) return VARIEDADE;
  const key = normalize(categoryName);
  if (BY_CATEGORY[key]) return BY_CATEGORY[key];
  // Categorias criadas por ti: reconhece as de roupa; senão, "variedade".
  if (/vestu|roupa|moda|cal[cç]|sapat|camis|vestid|t-?shirt/.test(key)) return COR;
  return VARIEDADE;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Frases já com o género certo: "um sabor / uma cor", "todos os sabores / todas as cores"… */
export function termText(t: VariantTerm) {
  const m = t.gender === 'm';
  return {
    ...t,
    One: cap(t.one),
    Many: cap(t.many),
    o: `${m ? 'o' : 'a'} ${t.one}`,
    um: `${m ? 'um' : 'uma'} ${t.one}`,
    este: `${m ? 'este' : 'esta'} ${t.one}`,
    deste: `${m ? 'deste' : 'desta'} ${t.one}`,
    novos: `${m ? 'novos' : 'novas'} ${t.many}`,
    todos: `${m ? 'todos os' : 'todas as'} ${t.many}`,
    Todos: `${m ? 'Todos os' : 'Todas as'} ${t.many}`,
  };
}
