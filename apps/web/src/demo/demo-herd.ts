import type { PullResponse } from '@family-herd/contracts/sync';
import { addDays, type LocalDate } from '@family-herd/domain/herd';

import { ANIMALS } from './demo-animals';
import {
  ANIMAL,
  CALVING,
  FARM_ID,
  inseminationId,
  lossId,
  noteId,
  PERSON,
  pregnancyId,
  weaningId,
} from './demo-ids';
import { NOTES } from './demo-notes';
import { DEMO_PHOTOS } from './demo-photos';

/**
 * The invented herd that visitors use. Every number of days below is counted back from the day of
 * the visit, so there is always a cow about to calve.
 */
export function demoHerd(today: LocalDate): PullResponse {
  const at = (daysAgo: number) => addDays(today, -daysAgo);
  const by = (person: keyof typeof PERSON, daysAgo: number) => ({
    registeredBy: PERSON[person],
    registeredAt: `${at(daysAgo)}T12:00:00.000Z`,
  });
  return {
    farm: { id: FARM_ID, name: 'Fazenda Boa Vista' },
    members: [
      { id: PERSON.cida, name: 'Cida' },
      { id: PERSON.zeCarlos, name: 'Zé Carlos' },
      { id: PERSON.luana, name: 'Luana' },
    ],
    animals: animals(at, by),
    photos: DEMO_PHOTOS.map(({ id, animalId, daysAgo }) => ({
      id,
      animalId,
      takenOn: at(daysAgo),
      uploadedAt: null,
      ...by('luana', daysAgo),
    })),
    ...breedingEvents(at, by),
    weanings: WEANINGS.map(([calfId, daysAgo], index) => ({
      id: weaningId(index),
      calfId,
      occurredOn: at(daysAgo),
      ...by('cida', daysAgo),
    })),
    notes: NOTES.map(([animalId, person, daysAgo, body], index) => ({
      id: noteId(index),
      animalId,
      body,
      notedOn: at(daysAgo),
      ...by(person, daysAgo),
    })),
  };
}

type At = (daysAgo: number) => LocalDate;
type By = (
  person: keyof typeof PERSON,
  daysAgo: number,
) => { registeredBy: string; registeredAt: string };

function animals(at: At, by: By): PullResponse['animals'] {
  return ANIMALS.map(({ bornDaysAgo, exit, ...known }) => ({
    earTag: null,
    sex: 'F',
    breed: 'Girolando',
    motherId: null,
    calvingId: null,
    fatherName: null,
    coverPhotoId: null,
    bornOn: at(bornDaysAgo),
    ...by('cida', bornDaysAgo),
    ...known,
    exit: exit === undefined ? null : exitOf(exit, at, by),
  }));
}

function exitOf(
  { leftDaysAgo, ...details }: NonNullable<(typeof ANIMALS)[number]['exit']>,
  at: At,
  by: By,
): PullResponse['animals'][number]['exit'] {
  return { ...details, leftOn: at(leftDaysAgo), ...by('zeCarlos', leftDaysAgo) };
}

const WEANINGS = [
  [ANIMAL.fumaca, 510],
  [ANIMAL.sereno, 30],
] as const;

interface Attempt {
  readonly cowId: string;
  readonly daysAgo: number;
  readonly semen: string | null;
  /** When the pregnancy was confirmed, if it took. */
  readonly confirmed?: number;
  /** When the pregnancy was lost. */
  readonly lost?: number;
  /** The calving it ended in. */
  readonly calving?: { readonly id: string; readonly daysAgo: number };
}

const INSEMINATIONS: readonly Attempt[] = [
  {
    cowId: ANIMAL.boneca,
    daysAgo: 1455,
    semen: 'Radar',
    confirmed: 1410,
    calving: { id: CALVING.estrela, daysAgo: 1170 },
  },
  {
    cowId: ANIMAL.mimosa,
    daysAgo: 1015,
    semen: 'Apolo',
    confirmed: 970,
    calving: { id: CALVING.fumaca, daysAgo: 730 },
  },
  {
    cowId: ANIMAL.cigana,
    daysAgo: 525,
    semen: 'Radar',
    confirmed: 480,
    calving: { id: CALVING.sereno, daysAgo: 240 },
  },
  { cowId: ANIMAL.mimosa, daysAgo: 426, semen: 'Jaguar' },
  {
    cowId: ANIMAL.mimosa,
    daysAgo: 405,
    semen: 'Jaguar',
    confirmed: 360,
    calving: { id: CALVING.twins, daysAgo: 120 },
  },
  { cowId: ANIMAL.estrela, daysAgo: 301, semen: 'Jaguar' },
  { cowId: ANIMAL.estrela, daysAgo: 280, semen: 'Jaguar', confirmed: 240 },
  { cowId: ANIMAL.flor, daysAgo: 271, semen: 'Radar', confirmed: 230 },
  { cowId: ANIMAL.jandaia, daysAgo: 261, semen: 'Apolo', confirmed: 215 },
  { cowId: ANIMAL.princesa, daysAgo: 160, semen: 'Radar', confirmed: 115, lost: 60 },
  { cowId: ANIMAL.morena, daysAgo: 150, semen: 'Jaguar', confirmed: 105 },
  { cowId: ANIMAL.estrela31, daysAgo: 40, semen: null },
  { cowId: ANIMAL.mimosa, daysAgo: 20, semen: 'Apolo' },
];

/** From before the family wrote the inseminations down. */
const OLD_CALVINGS = [
  { id: CALVING.mimosa, cowId: ANIMAL.boneca, daysAgo: 2555, stillbornCount: 0 },
  { id: CALVING.stillborn, cowId: ANIMAL.boneca, daysAgo: 1825, stillbornCount: 1 },
] as const;

function breedingEvents(
  at: At,
  by: By,
): Pick<PullResponse, 'inseminations' | 'pregnancies' | 'pregnancyLosses' | 'calvings'> {
  const recorded = INSEMINATIONS.map((attempt, index) => ({ ...attempt, index }));
  return {
    inseminations: recorded.map(({ index, cowId, daysAgo, semen }) => ({
      id: inseminationId(index),
      cowId,
      fatherName: semen,
      occurredOn: at(daysAgo),
      ...by('zeCarlos', daysAgo),
    })),
    pregnancies: recorded.flatMap(({ index, cowId, confirmed }) =>
      confirmed === undefined
        ? []
        : {
            id: pregnancyId(index),
            cowId,
            inseminationId: inseminationId(index),
            confirmedOn: at(confirmed),
            ...by('zeCarlos', confirmed),
          },
    ),
    pregnancyLosses: recorded.flatMap(({ index, cowId, lost }) =>
      lost === undefined
        ? []
        : {
            id: lossId(index),
            cowId,
            pregnancyId: pregnancyId(index),
            occurredOn: at(lost),
            ...by('cida', lost),
          },
    ),
    calvings: [
      ...OLD_CALVINGS.map(({ id, cowId, daysAgo, stillbornCount }) => ({
        id,
        cowId,
        inseminationId: null,
        occurredOn: at(daysAgo),
        stillbornCount,
        ...by('cida', daysAgo),
      })),
      ...recorded.flatMap(({ index, cowId, calving }) =>
        calving === undefined
          ? []
          : {
              id: calving.id,
              cowId,
              inseminationId: inseminationId(index),
              occurredOn: at(calving.daysAgo),
              stillbornCount: 0,
              ...by('cida', calving.daysAgo),
            },
      ),
    ],
  };
}
