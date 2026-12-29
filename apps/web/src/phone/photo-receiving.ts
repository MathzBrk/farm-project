import type { PullResponse } from '@family-herd/contracts/sync';
import type { AnimalPhoto } from '@family-herd/domain/herd';

import { recordsOf } from '@/herd/animal-records';
import { coverAmong } from '@/herd/cover-among';
import { eventOrder, latestFirst } from '@/herd/event-order';
import { logger } from '@/lib/logger';
import { type PhotoFiles, smallCopy } from '@/lib/reduce-image';

import type { PhoneData, PhoneSession } from './phone-store';
import { MAX_STORAGE_FAILURES, type PhotoParts } from './photo-exchange';
import { shownHerd } from './shown-herd';
import { isFull, withRoom } from './with-room';

/** Few, so no address expires on a slow signal, and an animal opened meanwhile goes next. */
const BATCH_SIZE = 5;

interface Wanted {
  readonly id: string;
  readonly isCover: boolean;
}

interface Round {
  readonly tried: Set<string>;
  storageFailures: number;
  /** Only covers still go in, in the place of other photos. */
  isPhoneFull: boolean;
}

/**
 * Receives the photos that this phone should have: all those of the animal opened last, and the
 * cover of each one. A failure is silent, as the place of each photo already says that it is
 * missing. `mustStop`: there is something new, and it may have to go before.
 */
export async function receivePhotos(parts: PhotoParts, mustStop: () => boolean): Promise<void> {
  const round: Round = { tried: new Set(), storageFailures: 0, isPhoneFull: false };
  while (!mustStop()) {
    const data = await parts.refresh();
    const batch = photosToReceive(data, round).slice(0, BATCH_SIZE);
    const { session } = data;
    if (!session?.token || batch.length === 0) return;
    const addresses = await askAddresses(parts, session.token, batch);
    if (!addresses) return;
    for (const photo of batch) {
      if (mustStop()) return;
      round.tried.add(photo.id);
      const address = addresses.get(photo.id);
      const canGoOn =
        address === undefined ||
        (await receivePhoto(parts, { photo, address, owner: session }, round));
      if (!canGoOn) return;
    }
  }
}

/** Where to receive each photo. One deleted in the meantime has none. Null without an answer. */
async function askAddresses(
  { store, api, refresh }: PhotoParts,
  token: string,
  batch: readonly Wanted[],
): Promise<ReadonlyMap<string, string> | null> {
  const photoIds = batch.map(({ id }) => id);
  const answer = await api.photoAddresses(token, photoIds);
  if (answer.ok) return new Map(answer.value.map(({ photoId, url }) => [photoId, url]));
  if (answer.reason === 'unauthenticated') {
    await withRoom(store, () => store.endSession(token));
    await refresh();
  }
  return null;
}

function photosToReceive(data: PhoneData, { tried, isPhoneFull }: Round): Wanted[] {
  const herd = shownHerd(data);
  if (!herd) return [];
  const here = new Set(data.photos.map(({ id }) => id));
  const covers = new Set(coversOf(herd, here));
  const opened = herd.photos
    .filter(({ animalId, uploadedAt }) => animalId === data.recentIds[0] && uploadedAt !== null)
    .map((photo) => ({ id: photo.id, order: eventOrder(photo.takenOn, photo) }))
    .toSorted(latestFirst)
    .map(({ id }) => id);
  return [...new Set([...opened, ...covers])]
    .filter((id) => !here.has(id) && !tried.has(id))
    .map((id) => ({ id, isCover: covers.has(id) }))
    .filter(({ isCover }) => isCover || !isPhoneFull);
}

/** Of the animals on the farm, and then of those that left. While one was not sent, the next. */
function coversOf(herd: PullResponse, here: ReadonlySet<string>): string[] {
  const canBeSeen = ({ id, uploadedAt }: AnimalPhoto) => uploadedAt !== null || here.has(id);
  return herd.animals
    .toSorted((a, b) => Number(a.exit !== null) - Number(b.exit !== null))
    .flatMap(({ id }) => {
      const records = recordsOf(herd, id);
      const cover = records && coverAmong(records, canBeSeen);
      return cover ? [cover.id] : [];
    });
}

interface Receiving {
  readonly photo: Wanted;
  readonly address: string;
  readonly owner: PhoneSession;
}

/** False when there is no reason to go on with the next ones. */
async function receivePhoto(
  parts: PhotoParts,
  { photo, address, owner }: Receiving,
  round: Round,
): Promise<boolean> {
  const answer = await parts.api.receivePhotoFile(address);
  if (!answer.ok) {
    round.storageFailures += 1;
    return round.storageFailures < MAX_STORAGE_FAILURES;
  }
  round.storageFailures = 0;
  const small = await smallCopy(answer.value);
  if (!small) {
    logger.warn('Could not open a photo that arrived', { photoId: photo.id });
    return true;
  }
  const isKept = await keep(parts, photo, { full: answer.value, small }, owner);
  if (!isKept) round.isPhoneFull = true;
  await parts.refresh();
  return isKept || !photo.isCover;
}

/** False when it does not fit. A cover may take the place of photos that are not. */
async function keep(
  { store }: PhotoParts,
  { id, isCover }: Wanted,
  files: PhotoFiles,
  owner: PhoneSession,
): Promise<boolean> {
  const write = () => store.keepReceived(id, files, owner);
  try {
    if (!isCover) await write();
    else {
      const bytes = files.full.size + files.small.size;
      await withRoom(store, write, { bytes, canRemoveCovers: false });
    }
    return true;
  } catch (error) {
    if (!isFull(error)) throw error;
    logger.info('There is no space for more photos of the family');
    return false;
  }
}
