import { describe, expect, it } from 'vitest';

import { operationSchema, type SyncOperation } from '../src/sync/index';
import { uuid } from './farm.fixture';

type DataByType = {
  [T in SyncOperation['type']]: Extract<SyncOperation, { type: T }>['data'];
};

const [COW, OTHER] = [uuid(10), uuid(99)];
const day = '2026-12-20';
const calf = { animalId: OTHER, name: null, earTag: '12', sex: 'F', breed: null } as const;

/** One valid example per operation; the type makes a missing one fail typecheck. */
const examples: DataByType = {
  registerAnimal: { ...calf, bornOn: day, motherId: COW, calvingId: null, fatherName: 'Trovão' },
  updateAnimal: { animalId: COW, changes: { name: 'Mimosa', breed: null } },
  registerExit: {
    animalId: COW,
    leftOn: day,
    reason: 'sold',
    salePriceInCents: 250_000,
    buyer: null,
  },
  undoExit: { animalId: COW },
  registerInsemination: { inseminationId: OTHER, cowId: COW, fatherName: null, occurredOn: day },
  registerPregnancy: { pregnancyId: OTHER, cowId: COW, inseminationId: uuid(20), confirmedOn: day },
  registerPregnancyLoss: {
    pregnancyLossId: OTHER,
    cowId: COW,
    pregnancyId: uuid(31),
    occurredOn: day,
  },
  registerCalving: {
    calvingId: uuid(40),
    cowId: COW,
    inseminationId: null,
    occurredOn: day,
    stillbornCount: 0,
    fatherName: null,
    calves: [calf],
  },
  registerWeaning: { weaningId: OTHER, calfId: COW, occurredOn: day },
  correctEventDate: { recordType: 'calving', recordId: OTHER, date: day },
  correctInseminationFather: { inseminationId: OTHER, fatherName: 'Trovão' },
  registerPhoto: { photoId: OTHER, animalId: COW, takenOn: day },
  setCoverPhoto: { animalId: COW, photoId: null },
  registerNote: { noteId: OTHER, animalId: COW, body: 'Vacinada', notedOn: day },
  updateNote: { noteId: OTHER, body: 'Vacinada', notedOn: day },
  voidRecord: { recordType: 'note', recordId: OTHER },
  renameFarm: { name: 'Sítio Novo' },
};

const envelope = { id: uuid(1), registeredAt: '2026-12-20T10:00:00.000Z' };

/** Parses the example of an operation with some of its data replaced. */
const parseWith = (type: SyncOperation['type'], changes: object) =>
  operationSchema.safeParse({ ...envelope, type, data: { ...examples[type], ...changes } });

const wrongPaths = (result: ReturnType<typeof parseWith>) =>
  result.error?.issues.map(({ path }) => path.join('.'));

describe('operationSchema', () => {
  it.each(Object.entries(examples))('accepts %s', (type, data) => {
    const operation = { ...envelope, type, data };

    expect(operationSchema.parse(operation)).toEqual(operation);
  });

  it('accepts a death', () => {
    const data = { animalId: COW, leftOn: day, reason: 'died', deathCause: 'Raio' };

    expect(operationSchema.safeParse({ ...envelope, type: 'registerExit', data }).success).toBe(
      true,
    );
  });

  it('refuses an operation it does not know', () => {
    const result = operationSchema.safeParse({ ...envelope, type: 'sellFarm', data: {} });

    expect(wrongPaths(result)).toEqual(['type']);
  });

  it.each<[SyncOperation['type'], object, string]>([
    ['undoExit', { animalId: '12' }, 'data.animalId'],
    ['undoExit', { exitRegisteredAt: '2026-12-01' }, 'data.exitRegisteredAt'],
    ['undoExit', { exitRegisteredAt: null }, 'data.exitRegisteredAt'],
    ['undoExit', { exitRegisteredAt: '0001-01-01T00:00:00.000Z' }, 'data.exitRegisteredAt'],
    ['registerWeaning', { occurredOn: '2026-02-30' }, 'data.occurredOn'],
    ['registerAnimal', { name: undefined }, 'data.name'],
    ['registerExit', { reason: 'lost' }, 'data.reason'],
    ['correctEventDate', { recordType: 'note' }, 'data.recordType'],
    ['registerNote', { body: '   ' }, 'data.body'],
    ['updateAnimal', { changes: { name: undefined } }, 'data.changes.name'],
    ['renameFarm', { name: '   ' }, 'data.name'],
    ['renameFarm', { name: 'a'.repeat(201) }, 'data.name'],
    ['renameFarm', { name: 'Sítio\0' }, 'data.name'],
    ['registerCalving', { calves: [calf, calf] }, 'data.calves'],
    ['registerCalving', { calves: [{ ...calf, animalId: COW }] }, 'data.calves'],
  ])('refuses %s with %j', (type, wrong, path) => {
    expect(wrongPaths(parseWith(type, wrong))).toEqual([path]);
  });

  it('takes the spaces around the name of the farm away', () => {
    expect(parseWith('renameFarm', { name: ' Sítio Novo ' }).data?.data).toEqual({
      name: 'Sítio Novo',
    });
  });

  it('reads ids in lower case, as the database returns them', () => {
    const id = '01900000-0000-7000-8000-0000000000ab';

    expect(parseWith('undoExit', { animalId: id.toUpperCase() }).data?.data).toEqual({
      animalId: id,
    });
  });

  it('keeps which exit an undo is about', () => {
    const data = { animalId: COW, exitRegisteredAt: '2026-12-01T10:00:00.000Z' };

    const result = parseWith('undoExit', data);

    expect(result.data?.data).toEqual(data);
  });

  it('accepts an undo from an app that does not say which exit it is about', () => {
    const data = { animalId: COW };

    const result = parseWith('undoExit', data);

    expect(result.data?.data).toEqual(data);
  });

  it('accepts twins', () => {
    const calves = [calf, { ...calf, animalId: uuid(98) }];

    expect(parseWith('registerCalving', { calves }).success).toBe(true);
  });

  it('keeps a field left out of the changes apart from a cleared one', () => {
    const result = parseWith('updateAnimal', { changes: { breed: null } });

    expect(result.data?.data).toEqual({ animalId: COW, changes: { breed: null } });
  });
});

describe('limits of what the database can store', () => {
  it.each<[SyncOperation['type'], object, object, string]>([
    ['registerExit', { salePriceInCents: 0 }, { salePriceInCents: -1 }, 'a negative price'],
    [
      'registerExit',
      { salePriceInCents: 999_999_999_999 },
      { salePriceInCents: 1_000_000_000_000 },
      'a price too high',
    ],
    ['registerCalving', { stillbornCount: 0 }, { stillbornCount: -1 }, 'a negative count'],
    ['registerCalving', { stillbornCount: 10 }, { stillbornCount: 11 }, 'too many stillborn'],
    ['updateNote', { body: 'a' }, { body: '' }, 'an empty note'],
    ['updateNote', { body: 'a'.repeat(5_000) }, { body: 'a'.repeat(5_001) }, 'a long note'],
    ['updateNote', { body: 'a b' }, { body: 'a\0b' }, 'a NUL character in a note'],
    ['registerAnimal', { earTag: '1'.repeat(200) }, { earTag: '1'.repeat(201) }, 'a long ear tag'],
    ['registerAnimal', { name: 'a b' }, { name: 'a\0b' }, 'a NUL character in a name'],
    ['registerPhoto', { takenOn: '1900-01-01' }, { takenOn: '1899-12-31' }, 'a date too old'],
  ])('%s accepts %j and refuses %j (%s)', (type, atLimit, pastLimit) => {
    expect(parseWith(type, atLimit).success).toBe(true);
    expect(parseWith(type, pastLimit).success).toBe(false);
  });

  it.each([
    ['1900-01-01T00:00:00.000Z', true],
    ['1899-12-31T23:59:59.999Z', false],
    ['2026-12-20T10:00:00Z', false],
    ['2026-12-20T10:00:00.000-03:00', false],
  ])('reads registeredAt %s: %s', (registeredAt, accepted) => {
    const operation = {
      ...envelope,
      registeredAt,
      type: 'undoExit',
      data: examples.undoExit,
    };

    expect(operationSchema.safeParse(operation).success).toBe(accepted);
  });
});
