const reais = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 0 });
const reaisAndCents = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2 });

/** "R$ 4.800" or "R$ 4.800,50" */
export function priceLabel(cents: number): string {
  const format = cents % 100 === 0 ? reais : reaisAndCents;
  return `R$ ${format.format(cents / 100)}`;
}
