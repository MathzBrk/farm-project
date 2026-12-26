import type { LocalDate } from '@family-herd/domain/herd';

/**
 * Sorts events by day, then by when they were recorded. One save can record two events, which tie:
 * `toSorted` keeps those in the order of the list, so a list starts with what happens last.
 */
export const eventOrder = (
  date: LocalDate,
  { registeredAt }: { readonly registeredAt: string },
): string => `${date} ${registeredAt}`;

/** For `toSorted`. */
export const latestFirst = (one: { order: string }, other: { order: string }): number =>
  other.order.localeCompare(one.order);
