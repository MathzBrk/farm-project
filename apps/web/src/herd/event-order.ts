import type { LocalDate, Registration } from '@family-herd/domain/herd';

/** Sorts events by day, then by when they were recorded. The id keeps an exact tie stable. */
export const eventOrder = (
  date: LocalDate,
  { registeredAt, id }: Registration & { readonly id: string },
): string => `${date} ${registeredAt} ${id}`;

/** For `toSorted`. */
export const latestFirst = (one: { order: string }, other: { order: string }): number =>
  other.order.localeCompare(one.order);
