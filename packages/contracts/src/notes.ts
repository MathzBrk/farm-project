import { z } from 'zod';

// Request schemas: the API parses with them, clients derive their input types from them.

export const CreateNoteInputSchema = z.object({
  title: z.string().trim().min(1).max(120),
  content: z.string().max(5000).nullish(),
});

/** What a client sends (before trimming and defaults). */
export type CreateNoteInput = z.input<typeof CreateNoteInputSchema>;

/** Query strings are text, so `limit` is coerced. */
export const ListNotesQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const NoteParamsSchema = z.object({
  id: z.uuid(),
});

/** A note as the API serializes it: dates are ISO 8601 strings. */
export interface Note {
  id: string;
  title: string;
  content: string | null;
  createdAt: string;
  updatedAt: string;
}
