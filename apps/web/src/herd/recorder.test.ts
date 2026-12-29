import type { PullResponse } from '@family-herd/contracts/sync';
import { describe, expect, it } from 'vitest';

import type { HerdOperation } from '@/herd/operations';
import { sampleHerd } from '@/mock/sample-herd';
import { ANIMAL, MEMBER } from '@/mock/sample-ids';

import { recordAll } from './recorder';

const TODAY = '2026-12-14';
const herd = sampleHerd(TODAY);
const recording = {
  today: TODAY,
  registeredBy: MEMBER.junior,
  registeredAt: `${TODAY}T15:00:00.000Z`,
};
const byJunior = { registeredBy: MEMBER.junior, registeredAt: recording.registeredAt };

/** The herd after a recording that has to work. */
function herdOf(outcome: ReturnType<typeof recordAll>): PullResponse {
  if (!outcome.ok) throw new Error(outcome.error);
  return outcome.value;
}

const animalIn = ({ animals }: PullResponse, id: string) =>
  animals.find((animal) => animal.id === id);
const lastOf = (events: readonly { id: string; cowId: string }[], cowId: string) =>
  events.findLast((event) => event.cowId === cowId)?.id ?? '';

const insemination = {
  type: 'registerInsemination',
  data: { inseminationId: 'i', cowId: ANIMAL.boneca, fatherName: 'Jaguar', occurredOn: TODAY },
} satisfies HerdOperation;
/** Goes back to the insemination above. */
const pregnancyOfBoneca: HerdOperation = {
  type: 'registerPregnancy',
  data: { pregnancyId: 'p', cowId: ANIMAL.boneca, inseminationId: 'i', confirmedOn: TODAY },
};
const calving = ({ inseminationId }: { inseminationId: string }): HerdOperation => ({
  type: 'registerCalving',
  data: {
    calvingId: 'c',
    cowId: ANIMAL.estrela,
    inseminationId,
    occurredOn: TODAY,
    stillbornCount: 1,
    fatherName: null,
    calves: [{ animalId: 'calf', name: 'Lua', earTag: null, sex: 'F', breed: null }],
  },
});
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
    const outcome = recordAll(herd, [{ type: 'registerAnimal', data: newAnimal }], recording);

    expect(animalIn(herdOf(outcome), 'new')).toMatchObject({ name: 'Lua', ...byJunior });
  });

  it('updates an animal and keeps who registered it', () => {
    const update: HerdOperation = {
      type: 'updateAnimal',
      data: { animalId: ANIMAL.mimosa, changes: { fatherName: 'Radar' } },
    };

    const outcome = recordAll(herd, [update], recording);

    expect(animalIn(herdOf(outcome), ANIMAL.mimosa)).toEqual({
      ...animalIn(herd, ANIMAL.mimosa),
      fatherName: 'Radar',
    });
  });

  it('records an exit', () => {
    const outcome = recordAll(herd, [sale], recording);

    expect(animalIn(herdOf(outcome), ANIMAL.boneca)?.exit).toMatchObject({
      reason: 'sold',
      ...byJunior,
    });
  });

  it('undoes an exit as if it had never been recorded', () => {
    const undo: HerdOperation = { type: 'undoExit', data: { animalId: ANIMAL.boneca } };

    const outcome = recordAll(herd, [sale, undo], recording);

    expect(herdOf(outcome)).toEqual(herd);
  });

  it('leaves an exit alone when the one to undo is another', () => {
    const undo: HerdOperation = {
      type: 'undoExit',
      data: { animalId: ANIMAL.malhada, exitRegisteredAt: '2020-01-01T10:00:00.000Z' },
    };

    const outcome = recordAll(herd, [undo], recording);

    expect(herdOf(outcome)).toEqual(herd);
  });

  it('brings an animal back without its tag when another one uses it now', () => {
    const operations: HerdOperation[] = [
      { type: 'registerAnimal', data: { ...newAnimal, earTag: '27' } },
      { type: 'undoExit', data: { animalId: ANIMAL.malhada } },
    ];

    const outcome = recordAll(herd, operations, recording);

    expect(animalIn(herdOf(outcome), ANIMAL.malhada)).toMatchObject({ exit: null, earTag: null });
  });

  it('changes nothing when the exit of an animal on the farm is undone', () => {
    const undo: HerdOperation = { type: 'undoExit', data: { animalId: ANIMAL.mimosa } };

    const outcome = recordAll(herd, [undo], recording);

    expect(herdOf(outcome)).toEqual(herd);
  });

  it('registers an animal without a tag that another one uses', () => {
    const operation: HerdOperation = {
      type: 'registerAnimal',
      data: { ...newAnimal, earTag: '12' },
    };

    const outcome = recordAll(herd, [operation], recording);

    expect(animalIn(herdOf(outcome), 'new')).toMatchObject({ name: 'Lua', earTag: null });
  });

  it('keeps the tag of an animal when the new one is in use', () => {
    const update: HerdOperation = {
      type: 'updateAnimal',
      data: { animalId: ANIMAL.estrela31, changes: { earTag: '12', breed: 'Gir' } },
    };

    const outcome = recordAll(herd, [update], recording);

    expect(animalIn(herdOf(outcome), ANIMAL.estrela31)).toMatchObject({
      earTag: '031',
      breed: 'Gir',
    });
  });

  it('gives a tag to only one of two calves', () => {
    const twin = { name: null, earTag: '90', sex: 'F', breed: null } as const;
    const operation: HerdOperation = {
      type: 'registerCalving',
      data: {
        calvingId: 'c',
        cowId: ANIMAL.estrela,
        inseminationId: null,
        occurredOn: TODAY,
        stillbornCount: 0,
        fatherName: null,
        calves: [
          { ...twin, animalId: 'one' },
          { ...twin, animalId: 'other' },
        ],
      },
    };

    const outcome = recordAll(herd, [operation], recording);

    const tags = herdOf(outcome).animals.slice(-2);
    expect(tags).toMatchObject([{ earTag: '90' }, { earTag: null }]);
  });

  it('records an insemination', () => {
    const outcome = recordAll(herd, [insemination], recording);

    expect(herdOf(outcome).inseminations.at(-1)).toMatchObject({
      cowId: ANIMAL.boneca,
      fatherName: 'Jaguar',
      ...byJunior,
    });
  });

  it('records a pregnancy', () => {
    const inseminationId = lastOf(herd.inseminations, ANIMAL.estrela31);
    const pregnancy: HerdOperation = {
      type: 'registerPregnancy',
      data: { pregnancyId: 'p', cowId: ANIMAL.estrela31, inseminationId, confirmedOn: TODAY },
    };

    const outcome = recordAll(herd, [pregnancy], recording);

    expect(herdOf(outcome).pregnancies.at(-1)).toMatchObject({ id: 'p', ...byJunior });
  });

  it('records the loss of a pregnancy', () => {
    const pregnancyId = lastOf(herd.pregnancies, ANIMAL.estrela);
    const loss: HerdOperation = {
      type: 'registerPregnancyLoss',
      data: { pregnancyLossId: 'l', cowId: ANIMAL.estrela, pregnancyId, occurredOn: TODAY },
    };

    const outcome = recordAll(herd, [loss], recording);

    expect(herdOf(outcome).pregnancyLosses).toMatchObject([{ id: 'l', ...byJunior }]);
  });

  it('records a calving and its calves', () => {
    const inseminationId = lastOf(herd.inseminations, ANIMAL.estrela);
    const operation = calving({ inseminationId });

    const outcome = recordAll(herd, [operation], recording);

    const after = herdOf(outcome);
    expect(after.calvings.at(-1)).toMatchObject({ id: 'c', stillbornCount: 1, ...byJunior });
    expect(animalIn(after, 'calf')).toMatchObject({ calvingId: 'c', motherId: ANIMAL.estrela });
  });

  it('records a weaning', () => {
    const weaning: HerdOperation = {
      type: 'registerWeaning',
      data: { weaningId: 'w', calfId: ANIMAL.pintada, occurredOn: TODAY },
    };

    const outcome = recordAll(herd, [weaning], recording);

    expect(herdOf(outcome).weanings.at(-1)).toMatchObject({ id: 'w', ...byJunior });
  });

  it('corrects the semen of an insemination', () => {
    const inseminationId = lastOf(herd.inseminations, ANIMAL.estrela31);
    const correction: HerdOperation = {
      type: 'correctInseminationFather',
      data: { inseminationId, fatherName: 'Apolo' },
    };

    const outcome = recordAll(herd, [correction], recording);

    const corrected = herdOf(outcome).inseminations.find(({ id }) => id === inseminationId);
    expect(corrected?.fatherName).toBe('Apolo');
  });

  it('records a photo and a note', () => {
    const operations: HerdOperation[] = [
      { type: 'registerPhoto', data: { photoId: 'f', animalId: ANIMAL.boneca, takenOn: TODAY } },
      {
        type: 'registerNote',
        data: { noteId: 'n', animalId: ANIMAL.boneca, body: 'Mansa', notedOn: TODAY },
      },
    ];

    const outcome = recordAll(herd, operations, recording);

    const after = herdOf(outcome);
    expect(after.photos.at(-1)).toMatchObject({ id: 'f', ...byJunior });
    expect(after.notes.at(-1)).toMatchObject({ body: 'Mansa', ...byJunior });
  });

  it('keeps the chosen cover after a newer photo', () => {
    const [chosen] = herd.photos.filter(({ animalId }) => animalId === ANIMAL.estrela);
    const choice: HerdOperation = {
      type: 'setCoverPhoto',
      data: { animalId: ANIMAL.estrela, photoId: chosen?.id ?? '' },
    };
    const newer: HerdOperation = {
      type: 'registerPhoto',
      data: { photoId: 'newer', animalId: ANIMAL.estrela, takenOn: TODAY },
    };

    const outcome = recordAll(herd, [choice, newer], recording);

    expect(animalIn(herdOf(outcome), ANIMAL.estrela)?.coverPhotoId).toBe(chosen?.id);
  });

  it('deletes a photo', () => {
    const [photo] = herd.photos;
    const deletion: HerdOperation = {
      type: 'voidRecord',
      data: { recordType: 'photo', recordId: photo?.id ?? '' },
    };

    const outcome = recordAll(herd, [deletion], recording);

    expect(herdOf(outcome).photos).toEqual(herd.photos.slice(1));
  });

  it('lets an operation see the one before it', () => {
    const outcome = recordAll(herd, [insemination, pregnancyOfBoneca], recording);

    expect(herdOf(outcome).pregnancies.at(-1)).toMatchObject({ inseminationId: 'i' });
  });

  it('refuses all of them when one is refused', () => {
    const tomorrow: HerdOperation = {
      type: 'registerInsemination',
      data: { ...insemination.data, occurredOn: '2026-12-15' },
    };

    const outcome = recordAll(herd, [sale, tomorrow], recording);

    expect(outcome).toEqual({ ok: false, error: 'DATE_IN_FUTURE' });
  });

  it.each<[string, HerdOperation]>([
    ['cow', { type: 'registerInsemination', data: { ...insemination.data, cowId: 'nobody' } }],
    ['mother', { type: 'registerAnimal', data: { ...newAnimal, motherId: 'nobody' } }],
    [
      'mother of an animal already registered',
      {
        type: 'updateAnimal',
        data: { animalId: ANIMAL.mimosa, changes: { motherId: 'nobody' } },
      },
    ],
    ['calving', { type: 'registerAnimal', data: { ...newAnimal, calvingId: 'none' } }],
    ['insemination of a pregnancy', pregnancyOfBoneca],
    ['insemination of a calving', calving({ inseminationId: 'none' })],
    [
      'insemination to correct',
      { type: 'correctInseminationFather', data: { inseminationId: 'none', fatherName: null } },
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
    ['photo to delete', { type: 'voidRecord', data: { recordType: 'photo', recordId: 'none' } }],
    [
      'photo to choose as cover',
      { type: 'setCoverPhoto', data: { animalId: ANIMAL.mimosa, photoId: 'none' } },
    ],
  ])('refuses a %s that does not exist', (_, operation) => {
    const outcome = recordAll(herd, [operation], recording);

    expect(outcome).toEqual({ ok: false, error: 'RECORD_NOT_FOUND' });
  });
});
