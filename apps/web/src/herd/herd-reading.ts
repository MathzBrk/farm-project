import type { PullResponse } from '@family-herd/contracts/sync';
import { type LocalDate, suggestFatherNames } from '@family-herd/domain/herd';

import { animalViews, type Cover, type PhotosHere } from './animal-view';
import type { Herd } from './herd-context';

interface Facts {
  readonly today: LocalDate;
  readonly photosHere: PhotosHere;
  /** The last animals opened on this phone, latest first. */
  readonly recentIds: readonly string[];
}

type HerdReading = Pick<
  Herd,
  'today' | 'farm' | 'animals' | 'recent' | 'semenNames' | 'members' | 'memberName'
>;

/** What the screens read, worked out from the records of the farm. */
export function readHerd(data: PullResponse, { today, photosHere, recentIds }: Facts): HerdReading {
  const animals = animalViews(data, photosHere, today);
  return {
    today,
    farm: { name: data.farm.name, cover: farmCoverHere(photosHere) },
    animals,
    recent: recentIds.flatMap((recentId) => animals.find(({ id }) => id === recentId) ?? []),
    semenNames: suggestFatherNames(data.inseminations, data.animals),
    members: data.members,
    memberName: (memberId) => data.members.find(({ id }) => id === memberId)?.name ?? '',
  };
}

function farmCoverHere({ farmCoverId, small }: PhotosHere): Cover | null {
  const address = farmCoverId === null ? undefined : small.get(farmCoverId);
  return farmCoverId !== null && address !== undefined
    ? { photoId: farmCoverId, small: address }
    : null;
}

const RECENT_COUNT = 3;

/** The last animals opened, after opening one more. */
export const withRecent = (ids: readonly string[], animalId: string): readonly string[] =>
  [animalId, ...ids.filter((id) => id !== animalId)].slice(0, RECENT_COUNT);
