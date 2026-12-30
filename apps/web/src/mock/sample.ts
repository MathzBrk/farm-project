import type { PullResponse } from '@family-herd/contracts/sync';
import type { LocalDate } from '@family-herd/domain/herd';

import { sampleHerd } from './sample-herd';
import { ANIMAL, MEMBER } from './sample-ids';
import { SAMPLE_PHOTOS, type SamplePhoto } from './sample-photos';

/** A herd to show without a server, and who is using it. */
export interface Sample {
  readonly herdOn: (today: LocalDate) => PullResponse;
  readonly photos: readonly Pick<SamplePhoto, 'id' | 'urls'>[];
  /** Who is on this phone. */
  readonly memberId: string;
  /** The last animals opened, latest first. */
  readonly openedIds: readonly string[];
  /** How many records are waiting to be sent when it opens. */
  readonly waitingCount: number;
}

/** The herd of the design, which the tests of the screens use. */
export const DESIGN_SAMPLE: Sample = {
  herdOn: sampleHerd,
  photos: SAMPLE_PHOTOS,
  memberId: MEMBER.rosana,
  openedIds: [ANIMAL.estrela, ANIMAL.mimosa, ANIMAL.pintada],
  waitingCount: 2,
};
