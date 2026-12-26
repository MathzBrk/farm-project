import { z } from 'zod';

import { date, id } from '../sync/fields';
import { note } from '../sync/records';

const MAX_SEARCH = 200;

/** `GET /api/herd/notes`. The filters combine with the words. */
export const searchNotesQuerySchema = z.object({
  text: z
    .string()
    .trim()
    .min(1)
    .max(MAX_SEARCH)
    .refine((value) => !value.includes('\0')),
  animalId: id.optional(),
  registeredBy: id.optional(),
  /** First and last day, both included. */
  from: date.optional(),
  to: date.optional(),
});

export const searchNotesResponseSchema = z.object({ notes: z.array(note) });
