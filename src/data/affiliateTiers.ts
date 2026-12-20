// Espelha affiliate_tiers do back. Atualizar aqui quando as faixas forem alteradas no ERP.
export const AFFILIATE_TIERS = [
  { nome: 'Bronze', minimo: 1, maximo: 4, percentual: 10 },
  { nome: 'Prata', minimo: 5, maximo: 14, percentual: 12 },
  { nome: 'Ouro', minimo: 15, maximo: 29, percentual: 15 },
  { nome: 'Diamante', minimo: 30, maximo: null, percentual: 20 },
] as const;
