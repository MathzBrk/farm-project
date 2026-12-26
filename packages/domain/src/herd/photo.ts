import { fail, ok, type Result } from '../result';
import type { HerdErrorCode } from './errors';
import type { NewPhoto } from './inputs';
import type { Animal, AnimalPhoto, AnimalRecords, Recording } from './records';
import { registrationOf } from './registration';
import { descending } from './sorting';

/** A photo may be older than the app or arrive after the animal left, but not from the future. */
export function registerPhoto(
  { photoId: id, animalId, takenOn }: NewPhoto,
  recording: Recording,
): Result<AnimalPhoto, HerdErrorCode> {
  if (takenOn > recording.today) return fail('DATE_IN_FUTURE');
  return ok({ id, animalId, takenOn, uploadedAt: null, ...registrationOf(recording) });
}

/** Null goes back to showing the latest photo. */
export function setCoverPhoto(
  { animal, photos }: AnimalRecords,
  photoId: string | null,
): Result<Animal, HerdErrorCode> {
  if (photoId !== null && !photos.some(({ id }) => id === photoId)) return fail('RECORD_NOT_FOUND');
  return ok({ ...animal, coverPhotoId: photoId });
}

/** The chosen photo while it exists, otherwise the latest one. */
export function coverPhoto({ animal, photos }: AnimalRecords): AnimalPhoto | null {
  const chosen = photos.find(({ id }) => id === animal.coverPhotoId);
  const [latest] = photos.toSorted(
    descending(({ takenOn, registeredAt, id }) => `${takenOn} ${registeredAt} ${id}`),
  );
  return chosen ?? latest ?? null;
}
