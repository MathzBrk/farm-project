import type { HerdErrorCode, LocalDate } from '@family-herd/domain/herd';
import { createContext, use } from 'react';

import type { PhotoFiles } from '@/lib/reduce-image';

import type { AnimalView, Cover } from './animal-view';
import type { Notice } from './notices';
import type { HerdOperation } from './operations';

interface Member {
  readonly id: string;
  readonly name: string;
}

/** What is still only on this phone. */
export interface Waiting {
  /** How many records, except those of a photo: the photo stands for its record. */
  readonly count: number;
  readonly photoCount: number;
}

/** Where the records and photos of this phone are on their way to the family. */
export interface Sending extends Waiting {
  /**
   * `signed-out`: the family has to give a new code before anything is sent. `not-received`:
   * nothing waits, but the news of the family could not be fetched.
   */
  readonly status: 'waiting' | 'sending' | 'sent' | 'failed' | 'signed-out' | 'not-received';
}

/** Why this phone saved nothing: it is too full for the photo, or it could not write. */
type PhoneProblem = 'NO_SPACE_FOR_PHOTO' | 'NOT_SAVED';

/** Why nothing was saved: a rule of the herd, or this phone. */
export type RecordProblem = HerdErrorCode | PhoneProblem;

/**
 * Everything a screen reads and records. `PhoneHerd` provides it in the app of the family, and
 * `SampleHerd` in the sample. The screens do not know which one.
 */
export interface Herd {
  readonly today: LocalDate;
  readonly farm: {
    readonly name: string;
    /** Null while this phone has none: the screens then show the picture of the app. */
    readonly cover: Cover | null;
  };
  readonly animals: readonly AnimalView[];
  /** The last three animals opened on this phone, latest first. */
  readonly recent: readonly AnimalView[];
  /** The semen names already used, the latest first. */
  readonly semenNames: readonly string[];
  /** Who uses the app on this farm. */
  readonly members: readonly Member[];
  /** Who is on this phone: the author of the next records. */
  readonly member: Member;
  /** Who registered something, from the id in the record. */
  readonly memberName: (memberId: string) => string;

  readonly sending: Sending;
  /** What was not accepted as it was recorded, until the person reads it. */
  readonly notices: readonly Notice[];
  readonly dismissNotice: (noticeId: number) => void;

  readonly sendNow: () => void;
  readonly markOpened: (animalId: string) => void;

  /** The file of a photo, to show it large. Null when it is not on this phone. */
  readonly readPhoto: (photoId: string) => Promise<Blob | null>;

  /** Why these operations would be refused, or null. Saves nothing. */
  readonly check: (operations: readonly HerdOperation[]) => HerdErrorCode | null;
  /**
   * Saves all of them or, when one is refused, none. It ends when the phone has written them.
   * `photos` has the files of each photo id.
   */
  readonly record: (
    operations: readonly HerdOperation[],
    photos?: ReadonlyMap<string, PhotoFiles>,
  ) => Promise<RecordProblem | null>;
  /** Changes the cover of the farm, or nothing. It ends when the phone has written it. */
  readonly setFarmCover: (photoId: string, files: PhotoFiles) => Promise<PhoneProblem | null>;
}

export const HerdContext = createContext<Herd | null>(null);

export function useHerd(): Herd {
  const herd = use(HerdContext);
  if (!herd) throw new Error('useHerd needs a provider above it');
  return herd;
}
