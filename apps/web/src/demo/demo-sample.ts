import type { Sample } from '@/mock/sample';

import { demoHerd } from './demo-herd';
import { ANIMAL, PERSON } from './demo-ids';
import { DEMO_PHOTOS } from './demo-photos';

export const DEMO_SAMPLE: Sample = {
  herdOn: demoHerd,
  photos: DEMO_PHOTOS,
  memberId: PERSON.cida,
  openedIds: [ANIMAL.estrela, ANIMAL.mimosa, ANIMAL.lua],
  waitingCount: 0,
};
