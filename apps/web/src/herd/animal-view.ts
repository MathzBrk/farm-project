import type { PullResponse } from '@family-herd/contracts/sync';
import {
  type Action,
  type Animal,
  type AnimalPhoto,
  type AnimalRecords,
  availableActions,
  type BreedingState,
  breedingState,
  coverPhoto,
  fatherOf,
  type LocalDate,
  nursingCalves,
} from '@family-herd/domain/herd';

import { animalLabel, stateLabel } from './animal-labels';
import { recordsOf } from './animal-records';
import { eventOrder, latestFirst } from './event-order';

/** Where to load a photo from. The small one is for lists. */
export interface PhotoUrls {
  readonly full: string;
  readonly small: string;
}

interface PhotoView {
  readonly photo: AnimalPhoto;
  readonly urls: PhotoUrls;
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
  /** Latest first. */
  readonly photos: readonly PhotoView[];
  /** Null without a photo: the screens then show a drawing. */
  readonly cover: PhotoUrls | null;
}

export function animalViews(
  herd: PullResponse,
  photoUrls: ReadonlyMap<string, PhotoUrls>,
  today: LocalDate,
): AnimalView[] {
  return herd.animals.flatMap(({ id }) => {
    const records = recordsOf(herd, id);
    return records ? [animalView(herd, records, photoUrls, today)] : [];
  });
}

function animalView(
  herd: PullResponse,
  records: AnimalRecords,
  photoUrls: ReadonlyMap<string, PhotoUrls>,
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
  const cover = coverPhoto(records);
  const photos = records.photos
    .flatMap((photo) => {
      const urls = photoUrls.get(photo.id);
      return urls ? [{ photo, urls, order: eventOrder(photo.takenOn, photo) }] : [];
    })
    .toSorted(latestFirst);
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
    photos,
    cover: (cover && photoUrls.get(cover.id)) ?? null,
  };
}

/** It was not sold and did not die. */
export const isOnFarm = ({ records }: AnimalView): boolean => records.animal.exit === null;
