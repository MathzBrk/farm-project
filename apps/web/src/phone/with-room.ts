import type { PullResponse } from '@family-herd/contracts/sync';

import { recordsOf } from '@/herd/animal-records';
import { coverAmong } from '@/herd/cover-among';
import { logger } from '@/lib/logger';

import type { PhoneData, PhoneStore } from './phone-store';
import { shownHerd } from './shown-herd';

/** Nobody knows how much a farm takes, so this much is freed at least. */
const LEAST_ROOM = 5 * 1024 * 1024;

/** Whether it failed because there is no space left on the phone. */
export const isFull = (error: unknown): boolean =>
  error instanceof DOMException && error.name === 'QuotaExceededError';

interface Room {
  /** What is going to be written, when known. */
  readonly bytes?: number;
  /** False for a cover of the family: covers would take the place of each other for ever. */
  readonly canRemoveCovers?: boolean;
}

/**
 * Writes on the phone and, if it is full, once more after removing photos that can be received
 * again. The records always go before them.
 */
export async function withRoom<T>(
  store: PhoneStore,
  write: () => Promise<T>,
  { bytes = 0, canRemoveCovers = true }: Room = {},
): Promise<T> {
  try {
    return await write();
  } catch (error) {
    if (!isFull(error)) throw error;
    const photoIds = replaceablePhotos(await store.load(), canRemoveCovers);
    if (!(await store.makeRoom(photoIds, Math.max(bytes, LEAST_ROOM)))) throw error;
    logger.info('Removed photos because the phone is full');
    return await write();
  }
}

/**
 * The photos that the server has too: the oldest first, the covers after all others, and the one
 * of the farm at the end.
 */
function replaceablePhotos(data: PhoneData, canRemoveCovers: boolean): string[] {
  const { herd, photos } = data;
  // With what was recorded on this phone: a cover chosen here is a cover already.
  const shown = shownHerd(data);
  if (!herd || !shown) return [];
  const uploaded = new Set(
    herd.photos.filter(({ uploadedAt }) => uploadedAt !== null).map(({ id }) => id),
  );
  const covers = new Set(shown.animals.map(({ id }) => coverHere(shown, photos, id)));
  const photoIds = photos
    .filter(({ id, state }) => state === 'sent' && uploaded.has(id))
    .map(({ id }) => id);
  const others = photoIds.filter((id) => !covers.has(id));
  if (!canRemoveCovers) return others;
  const farmCovers = photos.filter(({ isFarmCover, state }) => isFarmCover && state === 'sent');
  return [...others, ...photoIds.filter((id) => covers.has(id)), ...farmCovers.map(({ id }) => id)];
}

/** The photo that shows this animal now, among those on this phone. */
export function coverHere(
  herd: PullResponse,
  photos: PhoneData['photos'],
  animalId: string,
): string | null {
  const records = recordsOf(herd, animalId);
  const here = new Set(photos.map(({ id }) => id));
  return (records && coverAmong(records, ({ id }) => here.has(id))?.id) ?? null;
}
