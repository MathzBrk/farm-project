import {
  CreateNoteInputSchema,
  ListNotesQuerySchema,
  type Note,
  NoteParamsSchema,
} from '@family-herd/contracts/notes';
import { Router } from 'express';

import { parse } from '../../errors';
import type { Note as NoteRow, PrismaClient } from '../../generated/prisma/client';
import { createNoteService } from './note.service';

/** Maps the database row to the wire format, so the compiler holds the API to the contract. */
function toNote({ id, title, content, createdAt, updatedAt }: NoteRow): Note {
  return {
    id,
    title,
    content,
    createdAt: createdAt.toISOString(),
    updatedAt: updatedAt.toISOString(),
  };
}

/**
 * REST routes for notes, mounted at /api/notes. Express 5 forwards rejected promises
 * to the error handler, so async handlers need no try/catch.
 */
export function createNoteRouter({ prisma }: { prisma: PrismaClient }) {
  const router = Router();
  const notes = createNoteService(prisma);

  router.get('/', async (req, res) => {
    const query = parse(ListNotesQuerySchema, req.query);
    res.json((await notes.list(query)).map(toNote));
  });

  router.get('/:id', async (req, res) => {
    const { id } = parse(NoteParamsSchema, req.params);
    res.json(toNote(await notes.getById(id)));
  });

  router.post('/', async (req, res) => {
    const input = parse(CreateNoteInputSchema, req.body);
    const note = await notes.create(input);
    res.status(201).location(`${req.baseUrl}/${note.id}`).json(toNote(note));
  });

  router.delete('/:id', async (req, res) => {
    const { id } = parse(NoteParamsSchema, req.params);
    await notes.delete(id);
    res.status(204).end();
  });

  return router;
}
