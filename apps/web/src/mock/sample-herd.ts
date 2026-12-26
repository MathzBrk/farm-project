import type { PullResponse } from '@family-herd/contracts/sync';
import { addDays, daysBetween, type LocalDate } from '@family-herd/domain/herd';

import { ANIMAL, eventId, FARM_ID, MEMBER, noteId } from './sample-ids';
import { SAMPLE_PHOTOS } from './sample-photos';

/** The day of the design. Every date below is written as if today were this day. */
const DESIGN_DAY: LocalDate = '2026-12-14';

type SampleAnimal = Partial<PullResponse['animals'][number]> &
  Pick<PullResponse['animals'][number], 'id' | 'name'>;

/** The herd of the design, moved so that its day is today. */
export function sampleHerd(today: LocalDate): PullResponse {
  const shift = daysBetween(DESIGN_DAY, today);
  const on = (day: LocalDate) => addDays(day, shift);
  const by = (member: keyof typeof MEMBER, day: LocalDate) => ({
    registeredBy: MEMBER[member],
    registeredAt: `${on(day)}T12:00:00.000Z`,
  });
  return {
    farm: { id: FARM_ID, name: 'Fazenda Boa Vista' },
    members: [
      { id: MEMBER.rosana, name: 'Rosana' },
      { id: MEMBER.junior, name: 'Junior' },
      { id: MEMBER.matheus, name: 'Matheus' },
    ],
    animals: animals(on, by),
    photos: SAMPLE_PHOTOS.map(({ id, animalId, takenOn }) => ({
      id,
      animalId,
      takenOn: on(takenOn),
      uploadedAt: null,
      ...by('rosana', takenOn),
    })),
    ...breedingEvents(on, by),
    weanings: (
      [
        [ANIMAL.mimosa, '2019-09-20'],
        [ANIMAL.estrela, '2025-03-10'],
        [ANIMAL.fumaca, '2024-07-15'],
      ] as const
    ).map(([calfId, day], index) => ({
      id: eventId(500 + index),
      calfId,
      occurredOn: on(day),
      ...by('rosana', day),
    })),
    notes: NOTES.map(([animalId, member, day, body], index) => ({
      id: noteId(index),
      animalId,
      body,
      notedOn: on(day),
      ...by(member, day),
    })),
  };
}

type On = (day: LocalDate) => LocalDate;
type By = (
  member: keyof typeof MEMBER,
  day: LocalDate,
) => { registeredBy: string; registeredAt: string };

/** Pregnant cows that only fill the list: id, name, tag, insemination, semen. */
const PREGNANT_COWS = [
  [ANIMAL.flor, 'Flor', '019', '2026-03-05', 'Radar'],
  [ANIMAL.jandaia, 'Jandaia', '022', '2026-03-06', 'Apolo'],
  [ANIMAL.cigana, 'Cigana', '015', '2026-03-06', 'Jaguar'],
  [ANIMAL.princesa, 'Princesa', '033', '2026-03-20', 'Radar'],
  [ANIMAL.morena, 'Morena', '036', '2026-04-01', 'Jaguar'],
] as const;

const CALVING = {
  mimosa: eventId(401),
  fumaca: eventId(402),
  estrela: eventId(403),
  pintada: eventId(404),
} as const;

function animals(on: On, by: By): PullResponse['animals'] {
  const animal = ({ bornOn = null, ...known }: SampleAnimal): PullResponse['animals'][number] => ({
    earTag: null,
    sex: 'F',
    breed: 'Girolando',
    motherId: null,
    calvingId: null,
    fatherName: null,
    coverPhotoId: null,
    exit: null,
    ...by('rosana', known.calvingId && bornOn !== null ? bornOn : '2026-01-02'),
    ...known,
    bornOn: bornOn === null ? null : on(bornOn),
  });
  return [
    animal({
      id: ANIMAL.estrela,
      name: 'Estrela',
      bornOn: '2024-09-08',
      motherId: ANIMAL.boneca,
      calvingId: CALVING.estrela,
      fatherName: 'Radar',
    }),
    animal({
      id: ANIMAL.estrela31,
      name: 'Estrela',
      earTag: '031',
      breed: 'Gir',
      bornOn: '2021-01-20',
    }),
    animal({
      id: ANIMAL.mimosa,
      name: 'Mimosa',
      earTag: '012',
      bornOn: '2019-03-12',
      motherId: ANIMAL.boneca,
      calvingId: CALVING.mimosa,
    }),
    animal({
      id: ANIMAL.boneca,
      name: 'Boneca',
      earTag: '008',
      breed: 'Gir',
      bornOn: '2014-02-15',
    }),
    animal({
      id: ANIMAL.pintada,
      name: 'Pintada',
      bornOn: '2026-01-20',
      motherId: ANIMAL.mimosa,
      calvingId: CALVING.pintada,
    }),
    animal({
      id: ANIMAL.fumaca,
      name: 'Fumaça',
      earTag: '040',
      sex: 'M',
      bornOn: '2024-01-05',
      motherId: ANIMAL.mimosa,
      calvingId: CALVING.fumaca,
    }),
    animal({
      id: ANIMAL.malhada,
      name: 'Malhada',
      earTag: '027',
      bornOn: '2020-10-10',
      exit: {
        reason: 'sold',
        leftOn: on('2026-06-30'),
        salePriceInCents: 480_000,
        buyer: 'o vizinho',
        ...by('junior', '2026-06-30'),
      },
    }),
    ...PREGNANT_COWS.map(([id, name, earTag]) =>
      animal({ id, name, earTag, bornOn: '2021-02-10' }),
    ),
  ];
}

/** Cow, day, semen, and the day the pregnancy was confirmed when it took. */
const INSEMINATIONS = [
  [ANIMAL.estrela, '2026-01-15', 'Jaguar', null],
  [ANIMAL.estrela, '2026-03-05', 'Jaguar', '2026-04-10'],
  [ANIMAL.mimosa, '2023-03-28', 'Apolo', '2023-05-05'],
  [ANIMAL.mimosa, '2025-03-22', 'Jaguar', null],
  [ANIMAL.mimosa, '2025-04-11', 'Jaguar', '2025-05-20'],
  [ANIMAL.mimosa, '2026-08-14', 'Jaguar', '2026-10-02'],
  [ANIMAL.estrela31, '2026-12-01', null, null],
  ...PREGNANT_COWS.map(([id, , , day, semen]) => [id, day, semen, addDays(day, 40)] as const),
] as const;

const inseminationId = (index: number) => eventId(100 + index);

function breedingEvents(
  on: On,
  by: By,
): Pick<PullResponse, 'inseminations' | 'pregnancies' | 'pregnancyLosses' | 'calvings'> {
  return {
    inseminations: INSEMINATIONS.map(([cowId, day, fatherName], index) => ({
      id: inseminationId(index),
      cowId,
      fatherName,
      occurredOn: on(day),
      ...by('junior', day),
    })),
    pregnancies: INSEMINATIONS.flatMap(([cowId, , , confirmedOn], index) =>
      confirmedOn === null
        ? []
        : {
            id: eventId(200 + index),
            cowId,
            inseminationId: inseminationId(index),
            confirmedOn: on(confirmedOn),
            ...by('junior', confirmedOn),
          },
    ),
    pregnancyLosses: [],
    calvings: (
      [
        [CALVING.mimosa, ANIMAL.boneca, null, '2019-03-12'],
        [CALVING.fumaca, ANIMAL.mimosa, inseminationId(2), '2024-01-05'],
        [CALVING.estrela, ANIMAL.boneca, null, '2024-09-08'],
        [CALVING.pintada, ANIMAL.mimosa, inseminationId(4), '2026-01-20'],
      ] as const
    ).map(([id, cowId, insemination, day]) => ({
      id,
      cowId,
      inseminationId: insemination,
      occurredOn: on(day),
      stillbornCount: 0,
      ...by('rosana', day),
    })),
  };
}

const NOTES = [
  [
    ANIMAL.mimosa,
    'junior',
    '2026-12-13',
    'Dei vermífugo na Mimosa e na Pintada. As duas comeram bem depois.',
  ],
  [
    ANIMAL.estrela,
    'rosana',
    '2026-12-11',
    'Estrela mancando da pata de trás. Passei pomada e dei o remédio pra dor.',
  ],
  [ANIMAL.pintada, 'rosana', '2026-12-05', 'Pintada tomou a vacina de brucelose.'],
  [
    ANIMAL.mimosa,
    'junior',
    '2026-11-28',
    'Mimosa com o úbere um pouco inchado. Veterinário passou remédio por 3 dias.',
  ],
  [ANIMAL.estrela, 'rosana', '2026-11-20', 'Estrela separada no piquete perto de casa até parir.'],
  [ANIMAL.boneca, 'rosana', '2026-10-20', 'Boneca está brava. Cuidado na hora de tirar leite.'],
] as const;
