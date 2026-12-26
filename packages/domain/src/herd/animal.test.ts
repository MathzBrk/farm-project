import { describe, expect, it } from 'vitest';

import { type Parents, registerAnimal, updateAnimal } from './animal';
import type { HerdErrorCode } from './errors';
import type { AnimalChanges, NewAnimal } from './inputs';
import type { Animal, AnimalRecords, Calving } from './records';
import {
  aCalf,
  aCalving,
  anAnimal,
  anInsemination,
  anOffspring,
  aRecording,
  recordsOf,
  soldOn,
  TODAY,
} from './records.fixture';

const newAnimal: NewAnimal = {
  animalId: 'estrela',
  name: ' Estrela ',
  earTag: '',
  sex: 'F',
  breed: 'Gir',
  bornOn: null,
  motherId: null,
  calvingId: null,
  fatherName: '  ',
};

const none = { mother: null, calving: null };
const fromMimosa = { motherId: 'mimosa', bornOn: '2026-10-20' };

describe('registerAnimal', () => {
  it('returns the animal, with its texts trimmed and the blank ones unknown', () => {
    expect(registerAnimal(newAnimal, none, aRecording)).toEqual({
      ok: true,
      value: {
        id: 'estrela',
        name: 'Estrela',
        earTag: null,
        sex: 'F',
        breed: 'Gir',
        bornOn: null,
        motherId: null,
        calvingId: null,
        fatherName: null,
        coverPhotoId: null,
        exit: null,
        registeredBy: 'joao',
        registeredAt: '2026-12-26T09:00:00.000Z',
      },
    });
  });

  it.each<[string, Partial<NewAnimal>, Animal | null, Calving | null]>([
    ['a mother without a birth date', { motherId: 'mimosa' }, anAnimal(), null],
    ['a mother born before', fromMimosa, anAnimal({ bornOn: '2020-01-01' }), null],
    ['the calving it was born in', { ...fromMimosa, calvingId: 'calving' }, anAnimal(), aCalving()],
  ])('accepts %s', (_, input, mother, calving) => {
    const result = registerAnimal({ ...newAnimal, ...input }, { mother, calving }, aRecording);

    expect(result).toMatchObject({ ok: true, value: input });
  });

  it.each<[string, HerdErrorCode, Partial<NewAnimal>, Partial<Parents>]>([
    ['itself as mother', 'OWN_MOTHER', { motherId: 'estrela' }, {}],
    ['a male as mother', 'NOT_FEMALE', { motherId: 'mimosa' }, { mother: anAnimal({ sex: 'M' }) }],
    ['a birth in the future', 'DATE_IN_FUTURE', { bornOn: '2026-12-27' }, {}],
    [
      'a mother born after it',
      'DATE_OUT_OF_ORDER',
      fromMimosa,
      { mother: anAnimal({ bornOn: '2026-10-21' }) },
    ],
    [
      'a mother that had already left',
      'AFTER_EXIT',
      fromMimosa,
      { mother: anAnimal({ exit: soldOn('2026-10-19') }) },
    ],
    [
      'a calving of another cow',
      'DIFFERENT_COW',
      fromMimosa,
      { mother: anAnimal(), calving: aCalving({ cowId: 'estrela' }) },
    ],
    [
      'a birth date other than the calving',
      'DATE_OUT_OF_ORDER',
      { ...fromMimosa, bornOn: '2026-10-21' },
      { mother: anAnimal(), calving: aCalving() },
    ],
  ])('refuses %s', (_, error, input, parents) => {
    const result = registerAnimal({ ...newAnimal, ...input }, { ...none, ...parents }, aRecording);

    expect(result).toEqual({ ok: false, error });
  });
});

describe('updateAnimal', () => {
  const update = (records: AnimalRecords, changes: AnimalChanges, mother: Animal | null = null) =>
    updateAnimal(records, changes, { mother, today: TODAY });

  it('changes only the given fields and leaves the original as it was', () => {
    const records = recordsOf({ animal: anAnimal({ breed: 'Gir', earTag: '7' }) });

    expect(update(records, { name: ' Estrela ', earTag: null })).toEqual({
      ok: true,
      value: { ...records.animal, name: 'Estrela', earTag: null },
    });
    expect(records.animal.name).toBe('Mimosa');
  });

  it.each<[string, AnimalRecords, AnimalChanges]>([
    ['the sex of an animal without events', recordsOf(), { sex: 'M' }],
    ['the name of a calf', recordsOf({ animal: aCalf() }), { name: 'Pintada' }],
    [
      'the same birth again on a calf',
      recordsOf({ animal: aCalf() }),
      { bornOn: '2026-10-20', motherId: 'mimosa' },
    ],
    [
      'the birth date to unknown',
      recordsOf({ animal: anAnimal({ bornOn: '2020-01-01' }) }),
      { bornOn: null },
    ],
    [
      'the birth date to the day of the first event',
      recordsOf({ inseminations: [anInsemination()] }),
      { bornOn: '2026-01-10' },
    ],
  ])('accepts %s', (_, records, changes) => {
    expect(update(records, changes)).toMatchObject({ ok: true, value: changes });
  });

  it.each<[string, HerdErrorCode, AnimalRecords, AnimalChanges]>([
    [
      'the birth date of a calf',
      'BIRTH_FROM_CALVING',
      recordsOf({ animal: aCalf() }),
      { bornOn: '2026-10-21' },
    ],
    [
      'the mother of a calf',
      'BIRTH_FROM_CALVING',
      recordsOf({ animal: aCalf() }),
      { motherId: null },
    ],
    [
      'the sex of an inseminated cow',
      'HAS_LINKED_RECORDS',
      recordsOf({ inseminations: [anInsemination()] }),
      { sex: 'M' },
    ],
    [
      'the sex of a mother',
      'HAS_LINKED_RECORDS',
      recordsOf({ offspring: [anOffspring()] }),
      { sex: 'M' },
    ],
    ['its mother to itself', 'OWN_MOTHER', recordsOf(), { motherId: 'mimosa' }],
    [
      'the birth date to after an event',
      'DATE_OUT_OF_ORDER',
      recordsOf({ inseminations: [anInsemination()] }),
      { bornOn: '2026-01-11' },
    ],
    [
      'the birth date to after the birth of its calf',
      'DATE_OUT_OF_ORDER',
      recordsOf({ offspring: [anOffspring()] }),
      { bornOn: '2026-10-21' },
    ],
    [
      'the birth date to after it left',
      'DATE_OUT_OF_ORDER',
      recordsOf({ animal: anAnimal({ exit: soldOn('2026-06-01') }) }),
      { bornOn: '2026-06-02' },
    ],
  ])('refuses to change %s', (_, error, records, changes) => {
    expect(update(records, changes)).toEqual({ ok: false, error });
  });

  it('checks a new mother', () => {
    const bull = anAnimal({ id: 'sultao', sex: 'M' });

    expect(update(recordsOf(), { motherId: 'sultao' }, bull)).toEqual({
      ok: false,
      error: 'NOT_FEMALE',
    });
  });

  it('refuses its own calf as mother', () => {
    const calf = anAnimal({ id: 'estrela', motherId: 'mimosa' });

    expect(update(recordsOf(), { motherId: 'estrela' }, calf)).toEqual({
      ok: false,
      error: 'OWN_MOTHER',
    });
  });

  it('ignores a calf whose birth date is not known', () => {
    const offspring = [anOffspring({ animal: anAnimal({ id: 'pintada', motherId: 'mimosa' }) })];

    expect(update(recordsOf({ offspring }), { bornOn: '2026-10-21' }).ok).toBe(true);
  });
});
