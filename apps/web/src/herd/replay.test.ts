import type { PullResponse } from '@family-herd/contracts/sync';
import { describe, expect, it } from 'vitest';

import { sampleHerd } from '@/mock/sample-herd';
import { ANIMAL, MEMBER } from '@/mock/sample-ids';

import type { HerdOperation, RecordedOperation } from './operations';
import { replay } from './replay';

const herd = sampleHerd('2026-12-14');
const AUTHOR = MEMBER.junior;

const recorded = (
  operation: HerdOperation,
  registeredAt = '2026-12-14T15:00:00.000Z',
): RecordedOperation => ({ ...operation, id: 'operation', registeredAt });

const insemination = recorded({
  type: 'registerInsemination',
  data: {
    inseminationId: 'insemination',
    cowId: ANIMAL.boneca,
    fatherName: 'Radar',
    occurredOn: '2026-12-14',
  },
});
const noteAbout = (animalId: string) =>
  recorded({
    type: 'registerNote',
    data: { noteId: 'note', animalId, body: 'Mancando', notedOn: '2026-12-14' },
  });
const note = noteAbout(ANIMAL.boneca);
const calving = recorded({
  type: 'registerCalving',
  data: {
    calvingId: 'calving',
    cowId: ANIMAL.estrela,
    inseminationId: null,
    occurredOn: '2026-12-14',
    stillbornCount: 0,
    fatherName: null,
    calves: [{ animalId: 'calf', name: 'Lua', earTag: null, sex: 'F', breed: null }],
  },
});
const weaning = recorded({
  type: 'registerWeaning',
  data: { weaningId: 'weaning', calfId: ANIMAL.pintada, occurredOn: '2026-12-14' },
});
const arrival = recorded({
  type: 'registerAnimal',
  data: {
    animalId: 'new',
    name: 'Nova',
    earTag: null,
    sex: 'F',
    breed: null,
    bornOn: null,
    motherId: null,
    calvingId: null,
    fatherName: null,
  },
});
const photo = recorded({
  type: 'registerPhoto',
  data: { photoId: 'photo', animalId: ANIMAL.boneca, takenOn: '2026-12-14' },
});
const sale = recorded({
  type: 'registerExit',
  data: {
    animalId: ANIMAL.boneca,
    leftOn: '2026-12-14',
    reason: 'sold',
    salePriceInCents: null,
    buyer: null,
  },
});

const died = (animalId: string): PullResponse => ({
  ...herd,
  animals: herd.animals.map((animal) =>
    animal.id === animalId
      ? {
          ...animal,
          exit: {
            reason: 'died',
            deathCause: null,
            leftOn: '2026-12-01',
            registeredBy: MEMBER.rosana,
            registeredAt: '2026-12-01T12:00:00.000Z',
          },
        }
      : animal,
  ),
});

describe('replay', () => {
  it('puts each record on top of the farm, with its author and moment', () => {
    const shown = replay(herd, [insemination, note], AUTHOR);

    const by = { registeredBy: AUTHOR, registeredAt: '2026-12-14T15:00:00.000Z' };
    expect(shown.inseminations.at(-1)).toMatchObject({ id: 'insemination', ...by });
    expect(shown.notes.at(-1)).toMatchObject({ id: 'note', ...by });
  });

  it.each([
    ['an animal', arrival],
    ['an insemination', insemination],
    ['a calving', calving],
    ['a weaning', weaning],
    ['a photo', photo],
    ['a note', note],
    ['an exit', sale],
  ])('shows %s once when the farm already has it', (_record, operation) => {
    const received = replay(herd, [operation], AUTHOR);

    const shown = replay(received, [operation], AUTHOR);

    expect(received).not.toEqual(herd);
    expect(shown).toEqual(received);
  });

  it('shows a pregnancy and its loss once when the farm already has them', () => {
    const pregnancy = recorded({
      type: 'registerPregnancy',
      data: {
        pregnancyId: 'pregnancy',
        cowId: ANIMAL.boneca,
        inseminationId: 'insemination',
        confirmedOn: '2026-12-14',
      },
    });
    const loss = recorded({
      type: 'registerPregnancyLoss',
      data: {
        pregnancyLossId: 'loss',
        cowId: ANIMAL.boneca,
        pregnancyId: 'pregnancy',
        occurredOn: '2026-12-14',
      },
    });
    const received = replay(herd, [insemination, pregnancy, loss], AUTHOR);

    const shown = replay(received, [insemination, pregnancy, loss], AUTHOR);

    expect(received.pregnancyLosses.at(-1)?.id).toBe('loss');
    expect(shown).toEqual(received);
  });

  it('changes nothing when the photo to delete is already gone', () => {
    const [photo, ...others] = herd.photos;
    const deletion = recorded({
      type: 'voidRecord',
      data: { recordType: 'photo', recordId: photo?.id ?? '' },
    });

    const shown = replay({ ...herd, photos: others }, [deletion], AUTHOR);

    expect(shown.photos).toEqual(others);
  });

  it('keeps the name of the farm typed on this phone over the one received', () => {
    const rename = recorded({ type: 'renameFarm', data: { name: 'Sítio Novo' } });

    const shown = replay(herd, [rename], AUTHOR);

    expect(shown).toEqual({ ...herd, farm: { ...herd.farm, name: 'Sítio Novo' } });
  });

  it('leaves out what is no longer possible and goes on', () => {
    const received = died(ANIMAL.boneca);

    const shown = replay(received, [insemination, noteAbout(ANIMAL.mimosa)], AUTHOR);

    expect(shown.inseminations).toEqual(received.inseminations);
    expect(shown.notes.at(-1)?.id).toBe('note');
  });
});
