import type { PullResponse } from '@family-herd/contracts/sync';
import {
  type Action,
  type Animal,
  type AnimalPhoto,
  type AnimalRecords,
  availableActions,
  type BreedingState,
  breedingState,
  fatherOf,
  type LocalDate,
  nursingCalves,
} from '@family-herd/domain/herd';

import { animalLabel, stateLabel } from './animal-labels';
import { recordsOf } from './animal-records';
import { coverAmong } from './cover-among';
import { eventOrder, latestFirst } from './event-order';

/** The photos that this phone can show. */
export interface PhotosHere {
  /** The address of each small image, by the id of the photo. */
  readonly small: ReadonlyMap<string, string>;
  /** The photo of the farm: the one that waits to be sent or, without one, the last that came. */
  readonly farmCoverId: string | null;
  /** Whether others are on their way. */
  readonly isReceiving: boolean;
}

export interface PhotoView {
  readonly photo: AnimalPhoto;
  /** The small image. Null while it is not on this phone. */
  readonly small: string | null;
  /** Why it is not here. `not-sent`: it is still only on the phone of who took it. */
  readonly missing: 'receiving' | 'needs-internet' | 'not-sent' | null;
}

/** The photo that identifies an animal or the farm. Its file is read apart, only where it is shown large. */
export interface Cover {
  readonly photoId: string;
  readonly small: string;
}

/** One animal with its records and everything the domain works out from them. */
export interface AnimalView {
  readonly id: string;
  /** Its name or, without one, something else to call it. */
  readonly label: string;
  readonly stateLabel: string;
  readonly records: AnimalRecords;
  readonly mother: Animal | null;
  readonly father: string | null;
  readonly breeding: BreedingState;
  readonly isNursing: boolean;
  readonly actions: readonly Action[];
  /** Latest first, with those that are not on this phone yet. */
  readonly photos: readonly PhotoView[];
  /**
   * Chosen among the photos that this phone can show. Null without any: the screens then show a
   * drawing.
   */
  readonly cover: Cover | null;
}

export function animalViews(
  herd: PullResponse,
  photosHere: PhotosHere,
  today: LocalDate,
): AnimalView[] {
  return herd.animals.flatMap(({ id }) => {
    const records = recordsOf(herd, id);
    return records ? [animalView(herd, records, photosHere, today)] : [];
  });
}

function animalView(
  herd: PullResponse,
  records: AnimalRecords,
  photosHere: PhotosHere,
  today: LocalDate,
): AnimalView {
  const { animal } = records;
  const motherRecords = animal.motherId === null ? null : recordsOf(herd, animal.motherId);
  const mother = motherRecords?.animal ?? null;
  const isNursing =
    motherRecords !== null &&
    nursingCalves(motherRecords, today).some(({ id }) => id === animal.id);
  const breeding = breedingState(records, today);
  const calving = herd.calvings.find(({ id }) => id === animal.calvingId);
  const insemination = herd.inseminations.find(({ id }) => id === calving?.inseminationId) ?? null;
  return {
    id: animal.id,
    label: animalLabel(animal, mother),
    stateLabel: stateLabel({ animal, isNursing, breeding }),
    records,
    mother,
    father: fatherOf(animal, insemination),
    breeding,
    isNursing,
    actions: availableActions(records, today),
    photos: photoViews(records, photosHere),
    cover: coverHere(records, photosHere),
  };
}

const photoViews = ({ photos }: AnimalRecords, { small, isReceiving }: PhotosHere): PhotoView[] =>
  photos
    .map((photo) => ({ photo, order: eventOrder(photo.takenOn, photo) }))
    .toSorted(latestFirst)
    .map(({ photo }) => {
      const address = small.get(photo.id);
      if (address !== undefined) return { photo, small: address, missing: null };
      if (photo.uploadedAt === null) return { photo, small: null, missing: 'not-sent' };
      return { photo, small: null, missing: isReceiving ? 'receiving' : 'needs-internet' };
    });

function coverHere(records: AnimalRecords, { small }: PhotosHere): Cover | null {
  const cover = coverAmong(records, ({ id }) => small.has(id));
  const address = cover && small.get(cover.id);
  return address ? { photoId: cover.id, small: address } : null;
}

/** It was not sold and did not die. */
export const isOnFarm = ({ records }: AnimalView): boolean => records.animal.exit === null;
