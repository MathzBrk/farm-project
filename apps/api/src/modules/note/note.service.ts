import type { CreateNoteInputSchema } from '@family-herd/contracts/notes';
import type { z } from 'zod';

import { notFound } from '../../errors';
import { type Note, Prisma, type PrismaClient } from '../../generated/prisma/client';

/** Note business rules. Routes validate HTTP input and call these. */
export function createNoteService(prisma: PrismaClient) {
  return {
    list({ limit }: { limit: number }): Promise<Note[]> {
      return prisma.note.findMany({ orderBy: { createdAt: 'desc' }, take: limit });
    },

    async getById(id: string): Promise<Note> {
      const note = await prisma.note.findUnique({ where: { id } });
      if (!note) throw notFound('Note', id);
      return note;
    },

    create({ title, content }: z.output<typeof CreateNoteInputSchema>): Promise<Note> {
      return prisma.note.create({ data: content === undefined ? { title } : { title, content } });
    },

    async delete(id: string): Promise<void> {
      try {
        await prisma.note.delete({ where: { id } });
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
          throw notFound('Note', id);
        }
        throw error;
      }
    },
  };
}
