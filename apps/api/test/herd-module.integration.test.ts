import { randomUUID } from 'node:crypto';

import { pullResponseSchema, type SyncOperation } from '@family-herd/contracts/sync';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import {
  createHerdModule,
  type OperationContext,
  type OperationOutcome,
} from '../src/modules/herd/herd.module';
import { Database } from '../src/platform/database';
import { truncateAll } from './helpers/db';
import { aNewAnimal, aNewCalf, anOperation, contextOf, REGISTERED_AT } from './helpers/herd';
import { createMemoryLogger } from './helpers/memory-logger';
import { insertMember, insertRow, type Member } from './helpers/records';

describe('createHerdModule (integration)', () => {
  const database = new Database(
    process.env.DATABASE_URL ?? '',
    createMemoryLogger('silent').logger,
  );
  let member: Member;

  beforeEach(async () => {
    await truncateAll(database);
    member = await insertMember(database);
  });
  afterAll(() => database.close());

  /** One operation of each type, in an order in which all of them are accepted. */
  function aWholeStory(): SyncOperation[] {
    const [cowId, steerId, calfId] = [randomUUID(), randomUUID(), randomUUID()];
    const [inseminationId, pregnancyId, pregnancyLossId] = [
      randomUUID(),
      randomUUID(),
      randomUUID(),
    ];
    const [calvingId, photoId, noteId] = [randomUUID(), randomUUID(), randomUUID()];
    return [
      anOperation('registerAnimal', aNewAnimal({ animalId: cowId, name: 'Mimosa' })),
      anOperation('registerAnimal', aNewAnimal({ animalId: steerId, sex: 'M' })),
      anOperation('updateAnimal', { animalId: cowId, changes: { earTag: '42' } }),
      anOperation('registerExit', {
        animalId: steerId,
        leftOn: '2026-06-01',
        reason: 'sold',
        salePriceInCents: 350_005,
        buyer: 'João',
      }),
      anOperation('undoExit', { animalId: steerId }),
      anOperation('registerInsemination', {
        inseminationId,
        cowId,
        fatherName: null,
        occurredOn: '2025-01-10',
      }),
      anOperation('correctInseminationFather', { inseminationId, fatherName: 'Sultão' }),
      anOperation('registerPregnancy', {
        pregnancyId,
        cowId,
        inseminationId,
        confirmedOn: '2025-03-10',
      }),
      anOperation('registerPregnancyLoss', {
        pregnancyLossId,
        cowId,
        pregnancyId,
        occurredOn: '2025-05-10',
      }),
      anOperation('voidRecord', { recordType: 'pregnancyLoss', recordId: pregnancyLossId }),
      anOperation('registerCalving', {
        calvingId,
        cowId,
        inseminationId,
        occurredOn: '2025-10-20',
        stillbornCount: 0,
        fatherName: null,
        calves: [aNewCalf({ animalId: calfId })],
      }),
      anOperation('correctEventDate', {
        recordType: 'calving',
        recordId: calvingId,
        date: '2025-10-21',
      }),
      anOperation('registerWeaning', {
        weaningId: randomUUID(),
        calfId,
        occurredOn: '2026-05-21',
      }),
      anOperation('registerPhoto', { photoId, animalId: calfId, takenOn: '2025-10-22' }),
      anOperation('setCoverPhoto', { animalId: calfId, photoId }),
      anOperation('registerNote', {
        noteId,
        animalId: cowId,
        body: 'Pariu bem',
        notedOn: '2025-10-21',
      }),
      anOperation('updateNote', { noteId, body: 'Pariu bem, sem ajuda', notedOn: '2025-10-21' }),
      anOperation('renameFarm', { name: 'Sítio Novo' }),
    ];
  }

  it('applies one operation of each type, and reads the herd they leave', async () => {
    const { operations, readHerd } = createHerdModule({ database });
    const story = aWholeStory();

    const outcomes: OperationOutcome[] = [];
    for (const operation of story) {
      const handle = operations[operation.type] as (
        operation: SyncOperation,
        context: OperationContext,
      ) => Promise<OperationOutcome>;
      outcomes.push(await handle(operation, contextOf(member)));
    }
    const herd = await readHerd(member.farmId);

    const farm = { id: member.farmId, name: 'Fazenda' };
    const members = [{ id: member.userId, name: 'Maria' }];
    expect(new Set(story.map(({ type }) => type))).toEqual(new Set(Object.keys(operations)));
    expect(outcomes).toEqual(story.map(() => ({ status: 'applied', warnings: [] })));
    expect(pullResponseSchema.parse({ farm, members, ...herd })).toEqual({
      farm,
      members,
      ...herd,
    });
    expect(herd).toMatchObject({
      photos: [{ takenOn: '2025-10-22', uploadedAt: null }],
      inseminations: [{ fatherName: 'Sultão' }],
      pregnancies: [{ confirmedOn: '2025-03-10' }],
      pregnancyLosses: [],
      calvings: [{ occurredOn: '2025-10-21' }],
      weanings: [{ occurredOn: '2026-05-21' }],
      notes: [{ body: 'Pariu bem, sem ajuda' }],
    });
    expect(herd.animals).toHaveLength(3);
    expect(herd.animals.find(({ calvingId }) => calvingId !== null)).toMatchObject({
      bornOn: '2025-10-21',
      coverPhotoId: herd.photos[0]?.id,
    });
  });

  // The list comes from the module: a new operation that forgets processOnce fails here.
  it.each(Object.keys(createHerdModule({ database }).operations) as SyncOperation['type'][])(
    'answers a %s that was already processed with its first outcome',
    async (type) => {
      const id = randomUUID();
      const outcome = { status: 'rejected', code: 'HAS_LINKED_RECORDS' };
      await insertRow(database, 'processed_operations', { farm_id: member.farmId, id, outcome });
      const handle = createHerdModule({ database }).operations[type] as (
        operation: unknown,
        context: OperationContext,
      ) => Promise<OperationOutcome>;

      const result = await handle(
        { id, type, registeredAt: REGISTERED_AT, data: {} },
        contextOf(member),
      );

      expect(result).toEqual(outcome);
    },
  );
});
