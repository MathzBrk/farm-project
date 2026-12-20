import { ErrorCode } from '@family-herd/contracts/errors';

import { HttpError } from '../../errors';
import { Prisma, type PrismaClient } from '../../generated/prisma/client';
import { createNoteService } from './note.service';

const ID = '0199a0c4-5b1e-7c3a-9f2d-1a2b3c4d5e6f';
const NOTE = {
  id: ID,
  title: 'Hello',
  content: null,
  createdAt: new Date('2026-01-01T00:00:00Z'),
  updatedAt: new Date('2026-01-01T00:00:00Z'),
};

function setup() {
  const note = {
    create: jest.fn(),
    findMany: jest.fn(),
    findUnique: jest.fn(),
    delete: jest.fn(),
  };
  const service = createNoteService({ note } as unknown as PrismaClient);
  return { note, service };
}

async function codeOf(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof HttpError) return error.code;
    throw error;
  }
  throw new Error('expected the call to fail');
}

describe('createNoteService', () => {
  it('creates a note, omitting content when it was not sent', async () => {
    const { note, service } = setup();
    note.create.mockResolvedValue(NOTE);

    await expect(service.create({ title: 'Hello' })).resolves.toBe(NOTE);
    expect(note.create).toHaveBeenCalledWith({ data: { title: 'Hello' } });
  });

  it('lists the newest notes first, up to the limit', async () => {
    const { note, service } = setup();
    note.findMany.mockResolvedValue([NOTE]);

    await expect(service.list({ limit: 20 })).resolves.toEqual([NOTE]);
    expect(note.findMany).toHaveBeenCalledWith({ orderBy: { createdAt: 'desc' }, take: 20 });
  });

  it('returns a note by id', async () => {
    const { note, service } = setup();
    note.findUnique.mockResolvedValue(NOTE);

    await expect(service.getById(ID)).resolves.toBe(NOTE);
    expect(note.findUnique).toHaveBeenCalledWith({ where: { id: ID } });
  });

  it('fails with NOT_FOUND for an unknown id', async () => {
    const { note, service } = setup();
    note.findUnique.mockResolvedValue(null);

    await expect(codeOf(service.getById(ID))).resolves.toBe(ErrorCode.NOT_FOUND);
  });

  it('deletes an existing note', async () => {
    const { note, service } = setup();
    note.delete.mockResolvedValue(NOTE);

    await expect(service.delete(ID)).resolves.toBeUndefined();
    expect(note.delete).toHaveBeenCalledWith({ where: { id: ID } });
  });

  it('maps a missing record (P2025) on delete to NOT_FOUND', async () => {
    const { note, service } = setup();
    note.delete.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('No record', {
        code: 'P2025',
        clientVersion: Prisma.prismaVersion.client,
      }),
    );

    await expect(codeOf(service.delete(ID))).resolves.toBe(ErrorCode.NOT_FOUND);
  });

  it('rethrows unexpected database errors', async () => {
    const { note, service } = setup();
    const failure = new Error('connection lost');
    note.delete.mockRejectedValue(failure);

    await expect(service.delete(ID)).rejects.toBe(failure);
  });
});
