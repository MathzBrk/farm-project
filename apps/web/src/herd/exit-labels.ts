import type { Exit, Sex } from '@family-herd/domain/herd';

import { priceLabel } from './money';

/** "Vendida", "Vendido" or "Morreu" */
export function exitLabel({ reason }: Pick<Exit, 'reason'>, sex: Sex): string {
  if (reason === 'died') return 'Morreu';
  return sex === 'F' ? 'Vendida' : 'Vendido';
}

/** "R$ 4.800, para o vizinho" or the cause of death; null when nothing more is known. */
export function exitDetails(exit: Exit): string | null {
  if (exit.reason === 'died') return exit.deathCause;
  const price = exit.salePriceInCents === null ? null : priceLabel(exit.salePriceInCents);
  const buyer = exit.buyer === null ? null : `para ${exit.buyer}`;
  return [price, buyer].filter((part) => part !== null).join(', ') || null;
}
