export type VoiceContext = 'fatura' | 'estoque';

export const VOICE_TIPS: Record<VoiceContext, { title: string; intro: string; examples: string[]; avoid: string }> = {
  fatura: {
    title: 'Vender por voz',
    intro: 'Diz o nome do produto e, se quiseres, a quantidade antes dele. O produto é posto no carrinho.',
    examples: ['"Pipoca"', '"3 pipoca"', '"Vendi 2 sumo de laranja"'],
    avoid: 'Diz um produto de cada vez e fala devagar. Usa o nome como o cadastraste.',
  },
  estoque: {
    title: 'Pesquisar por voz',
    intro: 'Diz só o nome do produto que procuras. Não precisas de dizer "procurar".',
    examples: ['"Pipoca"', '"Sumo de laranja"', '"Farinha"'],
    avoid: 'Diz só o nome, sem outras palavras. Fala devagar e perto do microfone.',
  },
};
