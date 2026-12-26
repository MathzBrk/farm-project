import { z } from 'zod';

/** In lower case, as PostgreSQL returns it, so two ids can be compared as text. */
export const id = z.uuid().toLowerCase();

/** A day, as YYYY-MM-DD. */
export const date = z.iso.date();

/** UTC with milliseconds, as `toISOString()` writes, so two instants sort correctly as text. */
export const instant = z.iso.datetime({ precision: 3 });

export const sex = z.enum(['F', 'M']);
