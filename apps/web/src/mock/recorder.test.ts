import type { PullResponse } from '@family-herd/contracts/sync';
import { describe, expect, it } from 'vitest';

import type { HerdOperation } from '@/herd/operations';

import { recordAll } from './recorder';
import { sampleHerd } from './sample-herd';
import { ANIMAL, MEMBER } from './sample-ids';

const TODAY = '2026-12-14';
const herd = sampleHerd(TODAY);
const recording = {
  today: TODAY,
  registeredBy: MEMBER.junior,
  registeredAt: `${TODAY}T15:00:00.000Z`,
};
const byJunior = { registeredBy: MEMBER.junior, registeredAt: recording.registeredAt };

const record = (operations: readonly HerdOperation[], start: PullResponse = herd) =>
  recordAll(start, operations, recording);

function recorded(operations: readonly HerdOperation[], start?: PullResponse): PullResponse {
  const outcome = record(operations, start);
  if (!outcome.ok) throw new Error(outcome.error);
  return outcome.value;
}

const animalIn = ({ animals }: PullResponse, id: string) =>
  animals.find((animal) => animal.id === id);
const inseminationOf = (cowId: string) =>
  herd.inseminations.findLast((insemination) => insemination.cowId === cowId)?.id ?? '';
const pregnancyOf = (cowId: string) =>
  herd.pregnancies.findLast((pregnancy) => pregnancy.cowId === cowId)?.id ?? '';

const insemination: HerdOperation = {
  type: 'registerInsemination',
  data: { inseminationId: 'i', cowId: ANIMAL.boneca, fatherName: 'Jaguar', occurredOn: TODAY },
};
const sale: HerdOperation = {
  type: 'registerExit',
  data: {
    animalId: ANIMAL.boneca,
    leftOn: TODAY,
    reason: 'sold',
    salePriceInCents: 100,
    buyer: null,
  },
};
const newAnimal = {
  animalId: 'new',
  name: 'Lua',
  earTag: null,
  sex: 'F',
  breed: null,
  bornOn: null,
  motherId: null,
  calvingId: null,
  fatherName: null,
} as const;

describe('recordAll', () => {
  it('registers an animal', () => {
    const after = recorded([{ type: 'registerAnimal', data: newAnimal }]);

    expect(animalIn(after, 'new')).toMatchObject({ name: 'Lua', ...byJunior });
  });

  it('updates an animal and keeps who registered it', () => {
    const after = recorded([
      { type: 'updateAnimal', data: { animalId: ANIMAL.mimosa, changes: { fatherName: 'Radar' } } },
    ]);

    expect(animalIn(after, ANIMAL.mimosa)).toEqual({
      ...animalIn(herd, ANIMAL.mimosa),
      fatherName: 'Radar',
    });
  });

  it('records an exit and undoes it', () => {
    const sold = recorded([sale]);
    const back = recorded([{ type: 'undoExit', data: { animalId: ANIMAL.boneca } }], sold);

    expect(animalIn(sold, ANIMAL.boneca)?.exit).toMatchObject({ reason: 'sold', ...byJunior });
    expect(back).toEqual(herd);
  });

  it('brings an animal back without its tag when another one uses it now', () => {
    const after = recorded([
      { type: 'registerAnimal', data: { ...newAnimal, earTag: '27' } },
      { type: 'undoExit', data: { animalId: ANIMAL.malhada } },
    ]);

    expect(animalIn(after, ANIMAL.malhada)).toMatchObject({ exit: null, earTag: null });
  });

  it('records an insemination', () => {
    expect(recorded([insemination]).inseminations.at(-1)).toMatchObject({
      cowId: ANIMAL.boneca,
      fatherName: 'Jaguar',
      ...byJunior,
    });
  });

  it('records a pregnancy', () => {
    const data = {
      pregnancyId: 'p',
      cowId: ANIMAL.estrela31,
      inseminationId: inseminationOf(ANIMAL.estrela31),
      confirmedOn: TODAY,
    };

    expect(recorded([{ type: 'registerPregnancy', data }]).pregnancies.at(-1)).toMatchObject({
      id: 'p',
      ...byJunior,
    });
  });

  it('records the loss of a pregnancy', () => {
    const data = {
      pregnancyLossId: 'l',
      cowId: ANIMAL.estrela,
      pregnancyId: pregnancyOf(ANIMAL.estrela),
      occurredOn: TODAY,
    };

    expect(recorded([{ type: 'registerPregnancyLoss', data }]).pregnancyLosses).toMatchObject([
      { id: 'l', ...byJunior },
    ]);
  });

  it('records a calving and its calves', () => {
    const calf = { animalId: 'calf', name: 'Lua', earTag: null, sex: 'F', breed: null } as const;
    const data = {
      calvingId: 'c',
      cowId: ANIMAL.estrela,
      inseminationId: inseminationOf(ANIMAL.estrela),
      occurredOn: TODAY,
      stillbornCount: 1,
      fatherName: null,
      calves: [calf],
    };
    const after = recorded([{ type: 'registerCalving', data }]);

    expect(after.calvings.at(-1)).toMatchObject({ id: 'c', stillbornCount: 1, ...byJunior });
    expect(animalIn(after, 'calf')).toMatchObject({ calvingId: 'c', motherId: ANIMAL.estrela });
  });

  it('records a weaning', () => {
    const data = { weaningId: 'w', calfId: ANIMAL.pintada, occurredOn: TODAY };

    expect(recorded([{ type: 'registerWeaning', data }]).weanings.at(-1)).toMatchObject({
      id: 'w',
      ...byJunior,
    });
  });

  it('corrects the semen of an insemination', () => {
    const inseminationId = inseminationOf(ANIMAL.estrela31);
    const after = recorded([
      { type: 'correctInseminationFather', data: { inseminationId, fatherName: 'Apolo' } },
    ]);

    expect(after.inseminations.find(({ id }) => id === inseminationId)?.fatherName).toBe('Apolo');
  });

  it('records a photo and a note', () => {
    const after = recorded([
      {
        type: 'registerPhoto',
        data: { photoId: 'f', animalId: ANIMAL.boneca, takenOn: TODAY },
      },
      {
        type: 'registerNote',
        data: { noteId: 'n', animalId: ANIMAL.boneca, body: 'Mansa', notedOn: TODAY },
      },
    ]);

    expect(after.photos.at(-1)).toMatchObject({ id: 'f', ...byJunior });
    expect(after.notes.at(-1)).toMatchObject({ body: 'Mansa', ...byJunior });
  });

  it('lets an operation see the one before it', () => {
    const pregnancy: HerdOperation = {
      type: 'registerPregnancy',
      data: { pregnancyId: 'p', cowId: ANIMAL.boneca, inseminationId: 'i', confirmedOn: TODAY },
    };

    expect(record([insemination, pregnancy]).ok).toBe(true);
    expect(record([pregnancy])).toEqual({ ok: false, error: 'RECORD_NOT_FOUND' });
  });

  it('refuses all of them when one is refused', () => {
    const tomorrow = { ...insemination.data, occurredOn: '2026-12-15' };

    expect(record([sale, { type: 'registerInsemination', data: tomorrow }])).toEqual({
      ok: false,
      error: 'DATE_IN_FUTURE',
    });
  });

  it.each<[string, HerdOperation]>([
    ['cow', { ...insemination, data: { ...insemination.data, cowId: 'nobody' } }],
    ['mother', { type: 'registerAnimal', data: { ...newAnimal, motherId: 'nobody' } }],
    ['calving', { type: 'registerAnimal', data: { ...newAnimal, calvingId: 'none' } }],
    [
      'insemination',
      {
        type: 'correctInseminationFather',
        data: { inseminationId: 'none', fatherName: null },
      },
    ],
    [
      'insemination of the calving',
      {
        type: 'registerCalving',
        data: {
          calvingId: 'c',
          cowId: ANIMAL.estrela,
          inseminationId: 'none',
          occurredOn: TODAY,
          stillbornCount: 0,
          fatherName: null,
          calves: [],
        },
      },
    ],
    [
      'pregnancy',
      {
        type: 'registerPregnancyLoss',
        data: {
          pregnancyLossId: 'l',
          cowId: ANIMAL.estrela,
          pregnancyId: 'none',
          occurredOn: TODAY,
        },
      },
    ],
  ])('refuses a %s that does not exist', (_, operation) => {
    expect(record([operation])).toEqual({ ok: false, error: 'RECORD_NOT_FOUND' });
  });
});
