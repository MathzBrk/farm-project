import { addDays, type LocalDate } from '@family-herd/domain/herd';

// A LocalDate is read and written as UTC, so no time zone can move it to another day.
const formatter = (options: Intl.DateTimeFormatOptions) => {
  const format = new Intl.DateTimeFormat('pt-BR', { ...options, timeZone: 'UTC' });
  return (date: LocalDate) => format.format(new Date(date));
};

const weekday = formatter({ weekday: 'long' });
const shortMonth = formatter({ month: 'short' });

/** The day on this phone. */
export function localDateOf(now: Date): LocalDate {
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${String(now.getFullYear())}-${month}-${day}`;
}

/** "14 de dezembro" */
export const dayAndMonth = formatter({ day: 'numeric', month: 'long' });

/** "Segunda, 14 de dezembro" */
export function weekdayAndDay(date: LocalDate): string {
  const name = weekday(date).replace('-feira', '');
  return `${name.charAt(0).toUpperCase()}${name.slice(1)}, ${dayAndMonth(date)}`;
}

/** "Bom dia", "Boa tarde" or "Boa noite" */
export function greetingAt(now: Date): string {
  const hour = now.getHours();
  if (hour >= 5 && hour < 12) return 'Bom dia';
  return hour >= 12 && hour < 18 ? 'Boa tarde' : 'Boa noite';
}

/** "05/03/2026", for what already happened. */
export const fullDate = formatter({ day: '2-digit', month: '2-digit', year: 'numeric' });

/** "05/03" in the current year, "05/03/2025" in another one. */
export function shortDate(date: LocalDate, today: LocalDate): string {
  return yearOf(date) === yearOf(today) ? fullDate(date).slice(0, 5) : fullDate(date);
}

/** "Hoje", "Ontem" or the short date. */
export function recentDay(date: LocalDate, today: LocalDate): string {
  if (date === today) return 'Hoje';
  return date === addDays(today, -1) ? 'Ontem' : shortDate(date, today);
}

/** "por volta de 15 de dez.": a calving date is always an estimate. */
export function aroundDate(date: LocalDate): string {
  return `por volta de ${String(new Date(date).getUTCDate())} de ${shortMonth(date)}`;
}

/** "2026" */
export const yearOf = (date: LocalDate): string => date.slice(0, 4);

/** "2 anos", "3 meses" or, in the first month, "menos de 1 mês". */
export function ageOf(bornOn: LocalDate, today: LocalDate): string {
  const months = monthsBetween(bornOn, today);
  if (months < 1) return 'menos de 1 mês';
  if (months < 12) return months === 1 ? '1 mês' : `${String(months)} meses`;
  const years = Math.floor(months / 12);
  return years === 1 ? '1 ano' : `${String(years)} anos`;
}

function monthsBetween(from: LocalDate, to: LocalDate): number {
  const start = new Date(from);
  const end = new Date(to);
  const months =
    (end.getUTCFullYear() - start.getUTCFullYear()) * 12 + end.getUTCMonth() - start.getUTCMonth();
  return end.getUTCDate() < start.getUTCDate() ? months - 1 : months;
}
