const reais = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 0 });
const reaisAndCents = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2 });

/** "R$ 4.800" or "R$ 4.800,50" */
export function priceLabel(cents: number): string {
  const format = cents % 100 === 0 ? reais : reaisAndCents;
  return `R$ ${format.format(cents / 100)}`;
}

/**
 * Reais as people type them, in cents: "4800", "4.800" or "4.800,50". Null when it was left blank,
 * undefined when it is not a price.
 */
export function centsOf(typed: string): number | null | undefined {
  const text = typed.replace(/\s/g, '');
  if (text === '') return null;
  // A dot is only for thousands, so "48.5" is refused instead of guessed.
  if (!/^(\d{1,9}|\d{1,3}(\.\d{3}){1,2})(,\d{1,2})?$/.test(text)) return undefined;
  const [reais = '', cents = ''] = text.replaceAll('.', '').split(',');
  return Number(reais) * 100 + Number(cents.padEnd(2, '0'));
}
