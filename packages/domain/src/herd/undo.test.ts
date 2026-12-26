import { describe, expect, it } from 'vitest';

import type { AnimalRecords } from './records';
import {
  aCalf,
  aCalving,
  aLoss,
  anAnimal,
  anInsemination,
  anOffspring,
  aNote,
  aPhoto,
  aPregnancy,
  aWeaning,
  recordsOf,
  soldOn,
} from './records.fixture';
import { undoRecord } from './undo';

const linked = { ok: false, error: 'HAS_LINKED_RECORDS' };
const calf = (records: Partial<AnimalRecords> = {}) => recordsOf({ animal: aCalf(), ...records });

/** Each kind of record that keeps an animal from being undone. */
const ownRecords: [string, Partial<AnimalRecords>][] = [
  ['an insemination', { inseminations: [anInsemination()] }],
  ['a pregnancy', { pregnancies: [aPregnancy()] }],
  ['a loss', { pregnancyLosses: [aLoss()] }],
  ['a calving', { calvings: [aCalving()] }],
  ['an exit', { animal: anAnimal({ exit: soldOn('2026-06-01') }) }],
  ['a weaning', { weaning: aWeaning() }],
  ['offspring', { offspring: [anOffspring()] }],
  ['a photo', { photos: [aPhoto()] }],
  ['a note', { notes: [aNote()] }],
];

describe('undoRecord', () => {
  it.each(['pregnancyLoss', 'weaning', 'photo', 'note'] as const)(
    'always undoes a %s',
    (recordType) => {
      expect(undoRecord({ recordType, record: { id: 'x' } })).toEqual({
        ok: true,
        value: [{ recordType, recordId: 'x' }],
      });
    },
  );

  it.each<[string, Partial<AnimalRecords>, boolean]>([
    ['nothing linked', {}, true],
    ['a pregnancy', { pregnancies: [aPregnancy()] }, false],
    ['a calving', { calvings: [aCalving()] }, false],
    [
      'a calving from another insemination',
      { calvings: [aCalving({ inseminationId: 'x' })] },
      true,
    ],
  ])('an insemination with %s', (_, records, allowed) => {
    const result = undoRecord({
      recordType: 'insemination',
      record: anInsemination(),
      cow: recordsOf(records),
    });

    expect(result).toEqual(
      allowed
        ? { ok: true, value: [{ recordType: 'insemination', recordId: 'insemination' }] }
        : linked,
    );
  });

  it.each<[string, Partial<AnimalRecords>, boolean]>([
    ['nothing linked', {}, true],
    ['a loss', { pregnancyLosses: [aLoss()] }, false],
    ['a loss of another pregnancy', { pregnancyLosses: [aLoss({ pregnancyId: 'x' })] }, true],
    ['a calving', { calvings: [aCalving()] }, false],
  ])('a pregnancy with %s', (_, records, allowed) => {
    const result = undoRecord({
      recordType: 'pregnancy',
      record: aPregnancy(),
      cow: recordsOf(records),
    });

    expect(result).toEqual(
      allowed ? { ok: true, value: [{ recordType: 'pregnancy', recordId: 'pregnancy' }] } : linked,
    );
  });

  it('undoes the calves together with their calving', () => {
    const calves = [calf(), calf({ animal: aCalf({ id: 'twin' }) })];

    expect(undoRecord({ recordType: 'calving', record: aCalving(), calves })).toEqual({
      ok: true,
      value: [
        { recordType: 'calving', recordId: 'calving' },
        { recordType: 'animal', recordId: 'calf' },
        { recordType: 'animal', recordId: 'twin' },
      ],
    });
  });

  it('undoes nothing when one of the calves has a record of its own', () => {
    const calves = [calf(), calf({ photos: [aPhoto()] })];

    expect(undoRecord({ recordType: 'calving', record: aCalving(), calves })).toEqual(linked);
  });

  it('undoes an animal without records', () => {
    expect(undoRecord({ recordType: 'animal', record: recordsOf() })).toEqual({
      ok: true,
      value: [{ recordType: 'animal', recordId: 'mimosa' }],
    });
  });

  it.each(ownRecords)('keeps an animal that has %s', (_, records) => {
    expect(undoRecord({ recordType: 'animal', record: recordsOf(records) })).toEqual(linked);
  });
});
