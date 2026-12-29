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
  /**
   * The animal that a cover of the family is of. It only takes the place of the cover before it:
   * covers of different animals would push each other out for ever.
   */
  readonly coverOf?: string;
}

/**
 * Writes on the phone and, if it is full, once more after removing photos that can be received
 * again. The records always go before them.
 */
export async function withRoom<T>(
  store: PhoneStore,
  write: () => Promise<T>,
  { bytes = 0, coverOf }: Room = {},
): Promise<T> {
  try {
    return await write();
  } catch (error) {
    if (!isFull(error)) throw error;
    const photoIds = replaceablePhotos(await store.load(), coverOf);
    if (!(await store.makeRoom(photoIds, Math.max(bytes, LEAST_ROOM)))) throw error;
    logger.info('Removed photos because the phone is full');
    return await write();
  }
}

/** The photos that the server has too: the oldest first, and the covers after all others. */
function replaceablePhotos(data: PhoneData, coverOf?: string): string[] {
  const { herd, photos } = data;
  // With what was recorded on this phone: a cover chosen here is a cover already.
  const shown = shownHerd(data);
  if (!herd || !shown) return [];
  const uploaded = new Set(
    herd.photos.filter(({ uploadedAt }) => uploadedAt !== null).map(({ id }) => id),
  );
  const here = new Set(photos.map(({ id }) => id));
  const covers = new Map(
    shown.animals.map(({ id }) => {
      const records = recordsOf(shown, id);
      return [records && coverAmong(records, (photo) => here.has(photo.id))?.id, id];
    }),
  );
  const photoIds = photos
    .filter(({ id, state }) => state === 'sent' && uploaded.has(id))
    .map(({ id }) => id);
  return [
    ...photoIds.filter((id) => !covers.has(id)),
    ...photoIds.filter((id) => covers.has(id) && (coverOf ?? covers.get(id)) === covers.get(id)),
  ];
}
