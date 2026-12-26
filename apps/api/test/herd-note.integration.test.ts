import { randomUUID } from 'node:crypto';

import type { SyncOperation } from '@family-herd/contracts/sync';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { RegisterNote } from '../src/modules/herd/application/use-cases/register-note';
import { UpdateNote } from '../src/modules/herd/application/use-cases/update-note';
import { Database } from '../src/platform/database';
import { truncateAll } from './helpers/db';
import {
  anOperation,
  contextOf,
  insertNote,
  REGISTERED_AT,
  rowOf,
  rowsOf,
  soldOn,
  TODAY,
  voidedBy,
} from './helpers/herd';
import { holdOpen, holdUndo, waitUntilBlocked } from './helpers/locks';
import { createMemoryLogger } from './helpers/memory-logger';
import { insertAnimal, insertMember, type Member } from './helpers/records';

const database = new Database(process.env.DATABASE_URL ?? '', createMemoryLogger('silent').logger);
let member: Member;
let neighbor: Member;
let animal: string;

beforeEach(async () => {
  await truncateAll(database);
  member = await insertMember(database);
  neighbor = await insertMember(database);
  animal = await insertAnimal(database, member);
});
afterAll(() => database.close());

describe('RegisterNote (integration)', () => {
  type NewNote = Extract<SyncOperation, { type: 'registerNote' }>['data'];

  const useCase = new RegisterNote(database);

  const aNewNote = (data: Partial<NewNote> = {}): NewNote => ({
    noteId: randomUUID(),
    animalId: animal,
    body: 'Vacinação contra aftosa',
    notedOn: '2026-07-12',
    ...data,
  });

  it('saves a note with its author and time', async () => {
    const data = aNewNote();
    const operation = anOperation('registerNote', data);

    const result = await useCase.execute(operation, contextOf(member));

    const note = await rowOf(database, 'notes', data.noteId);
    expect(result).toEqual({ status: 'applied', warnings: [] });
    expect(note).toMatchObject({
      farm_id: member.farmId,
      animal_id: animal,
      body: 'Vacinação contra aftosa',
      noted_on: '2026-07-12',
      registered_by: member.userId,
    });
    expect(new Date(String(note.registered_at)).toISOString()).toBe(REGISTERED_AT);
  });

  it('saves a note about an animal that left the farm', async () => {
    const sold = await insertAnimal(database, member, soldOn(member, '2026-06-01'));
    const data = aNewNote({ animalId: sold, notedOn: TODAY });
    const operation = anOperation('registerNote', data);

    const result = await useCase.execute(operation, contextOf(member));

    expect(result).toEqual({ status: 'applied', warnings: [] });
  });

  it('refuses a note from the future and saves nothing', async () => {
    const operation = anOperation('registerNote', aNewNote({ notedOn: '2026-12-27' }));

    const result = await useCase.execute(operation, contextOf(member));

    expect(result).toEqual({ status: 'rejected', code: 'DATE_IN_FUTURE' });
    expect(await rowsOf(database, 'notes')).toEqual([]);
  });

  it('does not find an animal that was undone', async () => {
    const undone = await insertAnimal(database, member, voidedBy(member));
    const operation = anOperation('registerNote', aNewNote({ animalId: undone }));

    const result = await useCase.execute(operation, contextOf(member));

    expect(result).toEqual({ status: 'rejected', code: 'RECORD_NOT_FOUND' });
  });

  it('does not find an animal of another farm', async () => {
    const strange = await insertAnimal(database, neighbor);
    const operation = anOperation('registerNote', aNewNote({ animalId: strange }));

    const result = await useCase.execute(operation, contextOf(member));

    expect(result).toEqual({ status: 'rejected', code: 'RECORD_NOT_FOUND' });
    expect(await rowsOf(database, 'notes')).toEqual([]);
  });

  it('applies the same note again, undone or not, without checking it', async () => {
    const id = await insertNote(database, member, animal, voidedBy(member));
    const before = await rowsOf(database, 'notes');
    const data = aNewNote({ noteId: id, notedOn: '2026-12-27' });
    const operation = anOperation('registerNote', data);

    const result = await useCase.execute(operation, contextOf(member));

    expect(result).toEqual({ status: 'applied', warnings: [] });
    expect(await rowsOf(database, 'notes')).toEqual(before);
  });

  it('refuses an id already used on another farm', async () => {
    const strange = await insertAnimal(database, neighbor);
    const id = await insertNote(database, neighbor, strange);
    const before = await rowsOf(database, 'notes');
    const operation = anOperation('registerNote', aNewNote({ noteId: id }));

    const result = await useCase.execute(operation, contextOf(member));

    expect(result).toEqual({ status: 'rejected', code: 'INVALID_OPERATION' });
    expect(await rowsOf(database, 'notes')).toEqual(before);
  });

  it('waits for the animal to be undone by someone else and does not find it', async () => {
    const release = await holdUndo(database, member, animal);
    const operation = anOperation('registerNote', aNewNote());

    const pending = useCase.execute(operation, contextOf(member));
    await waitUntilBlocked(database, 1);
    await release();
    const result = await pending;

    expect(result).toEqual({ status: 'rejected', code: 'RECORD_NOT_FOUND' });
  });
});

describe('UpdateNote (integration)', () => {
  const useCase = new UpdateNote(database);

  const changesOf = (noteId: string) => ({
    noteId,
    body: 'Vacinada de novo',
    notedOn: '2026-08-01',
  });

  it('replaces the text and the date and keeps who wrote it first', async () => {
    const id = await insertNote(database, member, animal);
    const before = await rowOf(database, 'notes', id);
    const operation = anOperation('updateNote', changesOf(id));

    const result = await useCase.execute(operation, contextOf(member));

    expect(result).toEqual({ status: 'applied', warnings: [] });
    expect(await rowOf(database, 'notes', id)).toEqual({
      ...before,
      body: 'Vacinada de novo',
      noted_on: '2026-08-01',
      search: expect.any(String) as unknown,
    });
  });

  it('refuses a date in the future', async () => {
    const id = await insertNote(database, member, animal);
    const before = await rowOf(database, 'notes', id);
    const operation = anOperation('updateNote', { ...changesOf(id), notedOn: '2026-12-27' });

    const result = await useCase.execute(operation, contextOf(member));

    expect(result).toEqual({ status: 'rejected', code: 'DATE_IN_FUTURE' });
    expect(await rowOf(database, 'notes', id)).toEqual(before);
  });

  it('does not find a note that does not exist', async () => {
    const operation = anOperation('updateNote', changesOf(randomUUID()));

    const result = await useCase.execute(operation, contextOf(member));

    expect(result).toEqual({ status: 'rejected', code: 'RECORD_NOT_FOUND' });
  });

  it('does not bring back a note that was undone', async () => {
    const id = await insertNote(database, member, animal, voidedBy(member));
    const before = await rowOf(database, 'notes', id);
    const operation = anOperation('updateNote', changesOf(id));

    const result = await useCase.execute(operation, contextOf(member));

    expect(result).toEqual({ status: 'rejected', code: 'RECORD_NOT_FOUND' });
    expect(await rowOf(database, 'notes', id)).toEqual(before);
  });

  it('waits for the note to be undone by someone else and does not find it', async () => {
    const id = await insertNote(database, member, animal);
    const release = await holdOpen(
      database,
      `WITH locked AS (SELECT id FROM animals WHERE farm_id = $1 AND id = $2 FOR UPDATE)
       UPDATE notes SET voided_at = now(), voided_by = $4
       WHERE farm_id = $1 AND id = $3 AND animal_id IN (SELECT id FROM locked)`,
      [member.farmId, animal, id, member.userId],
    );
    const operation = anOperation('updateNote', changesOf(id));

    const pending = useCase.execute(operation, contextOf(member));
    await waitUntilBlocked(database, 1);
    await release();
    const result = await pending;

    expect(result).toEqual({ status: 'rejected', code: 'RECORD_NOT_FOUND' });
  });

  it('does not find or change a note of another farm', async () => {
    const strange = await insertAnimal(database, neighbor);
    const id = await insertNote(database, neighbor, strange);
    const before = await rowOf(database, 'notes', id);
    const operation = anOperation('updateNote', changesOf(id));

    const result = await useCase.execute(operation, contextOf(member));

    expect(result).toEqual({ status: 'rejected', code: 'RECORD_NOT_FOUND' });
    expect(await rowOf(database, 'notes', id)).toEqual(before);
  });
});
