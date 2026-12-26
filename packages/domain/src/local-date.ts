/**
 * A day without time or time zone, as `YYYY-MM-DD`. Two dates compare correctly as text.
 * The contracts check the format before a date gets here.
 */
export type LocalDate = string;

const DAY_IN_MS = 86_400_000;

// Every day is read as UTC midnight, so no time zone or daylight saving can move it.
const toMs = (date: LocalDate) => new Date(date).getTime();

export function addDays(date: LocalDate, days: number): LocalDate {
  return new Date(toMs(date) + days * DAY_IN_MS).toISOString().slice(0, 10);
}

/** Days from `from` to `to`; negative when `to` is earlier. */
export function daysBetween(from: LocalDate, to: LocalDate): number {
  return (toMs(to) - toMs(from)) / DAY_IN_MS;
}
