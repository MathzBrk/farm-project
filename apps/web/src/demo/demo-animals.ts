import type { Animal, ExitDetails } from '@family-herd/domain/herd';

import { ANIMAL, CALVING } from './demo-ids';

type KnownAnimal = Pick<Animal, 'id' | 'name'> &
  Partial<Pick<Animal, 'earTag' | 'sex' | 'breed' | 'motherId' | 'calvingId' | 'fatherName'>> & {
    readonly bornDaysAgo: number;
    readonly exit?: ExitDetails & { readonly leftDaysAgo: number };
  };

export const ANIMALS: readonly KnownAnimal[] = [
  {
    id: ANIMAL.estrela,
    name: 'Estrela',
    earTag: '012',
    bornDaysAgo: 1170,
    motherId: ANIMAL.boneca,
    calvingId: CALVING.estrela,
  },
  { id: ANIMAL.flor, name: 'Flor', earTag: '019', breed: 'Gir', bornDaysAgo: 1800 },
  { id: ANIMAL.jandaia, name: 'Jandaia', earTag: '022', breed: 'Gir', bornDaysAgo: 1740 },
  { id: ANIMAL.morena, name: 'Morena', earTag: '036', bornDaysAgo: 1300 },
  { id: ANIMAL.boneca, name: 'Boneca', earTag: '008', breed: 'Gir', bornDaysAgo: 4380 },
  {
    id: ANIMAL.mimosa,
    name: 'Mimosa',
    earTag: '015',
    bornDaysAgo: 2555,
    motherId: ANIMAL.boneca,
    calvingId: CALVING.mimosa,
    fatherName: 'Radar',
  },
  {
    id: ANIMAL.pintada,
    name: 'Pintada',
    bornDaysAgo: 120,
    motherId: ANIMAL.mimosa,
    calvingId: CALVING.twins,
  },
  {
    id: ANIMAL.pingo,
    name: 'Pingo',
    sex: 'M',
    bornDaysAgo: 120,
    motherId: ANIMAL.mimosa,
    calvingId: CALVING.twins,
  },
  {
    id: ANIMAL.fumaca,
    name: 'Fumaça',
    earTag: '040',
    sex: 'M',
    bornDaysAgo: 730,
    motherId: ANIMAL.mimosa,
    calvingId: CALVING.fumaca,
  },
  {
    id: ANIMAL.estrela31,
    name: 'Estrela',
    earTag: '031',
    breed: 'Gir',
    bornDaysAgo: 2100,
  },
  { id: ANIMAL.princesa, name: 'Princesa', earTag: '033', bornDaysAgo: 1700 },
  { id: ANIMAL.cigana, name: 'Cigana', earTag: '027', bornDaysAgo: 2200 },
  {
    id: ANIMAL.sereno,
    name: 'Sereno',
    sex: 'M',
    bornDaysAgo: 240,
    motherId: ANIMAL.cigana,
    calvingId: CALVING.sereno,
  },
  { id: ANIMAL.lua, name: 'Lua', bornDaysAgo: 560 },
  {
    id: ANIMAL.malhada,
    name: 'Malhada',
    earTag: '029',
    breed: 'Gir',
    bornDaysAgo: 2600,
    exit: {
      reason: 'sold',
      leftDaysAgo: 180,
      salePriceInCents: 480_000,
      buyer: 'Seu Antônio',
    },
  },
  {
    id: ANIMAL.trovao,
    name: 'Trovão',
    earTag: '005',
    sex: 'M',
    bornDaysAgo: 3000,
    exit: {
      reason: 'died',
      leftDaysAgo: 400,
      deathCause: 'Picada de cobra',
    },
  },
];
