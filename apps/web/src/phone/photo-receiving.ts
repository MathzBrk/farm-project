import type { PullResponse } from '@family-herd/contracts/sync';
import type { AnimalPhoto } from '@family-herd/domain/herd';

import { recordsOf } from '@/herd/animal-records';
import { coverAmong } from '@/herd/cover-among';
import { eventOrder, latestFirst } from '@/herd/event-order';
import { logger } from '@/lib/logger';
import { type PhotoFiles, smallCopy } from '@/lib/reduce-image';

import type { PhoneData, PhoneSession, PhoneStore } from './phone-store';
import { MAX_STORAGE_FAILURES, type PhotoParts } from './photo-exchange';
import { shownHerd } from './shown-herd';
import { coverHere, isFull, withRoom } from './with-room';

/** Few, so no address expires on a slow signal, and an animal opened meanwhile goes next. */
const BATCH_SIZE = 5;

/** In the place of the id of an animal: the photo of the farm is a cover too. */
const FARM = 'farm';

interface Wanted {
  readonly id: string;
  /** The animal that it is the cover of, or `FARM`, if it is one. */
  readonly coverOf: string | null;
}

/** What went wrong since the app opened, so the same files are not received at each sync. */
export class ReceivingMemory {
  /** The photos that could not be opened, or did not fit. */
  readonly skipped = new Set<string>();
  /**
   * What still fits: any photo, only covers (in the place of other photos) or, on a phone full of
   * covers, only one that takes the place of the cover before it.
   */
  room: 'any' | 'covers' | 'newer-covers' = 'any';

  forget(): void {
    this.skipped.clear();
    this.room = 'any';
  }
}

interface Round {
  readonly memory: ReceivingMemory;
  readonly mustStop: () => boolean;
  readonly tried: Set<string>;
  storageFailures: number;
}

/**
 * Receives the photos that this phone should have: all those of the animal opened last, the one of
 * the farm, and the cover of each animal. A failure is silent, as the place of each photo already
 * says that it is missing. `mustStop`: there is something new, and it may have to go before.
 */
export async function receivePhotos(
  parts: PhotoParts,
  memory: ReceivingMemory,
  mustStop: () => boolean,
): Promise<void> {
  const round: Round = { memory, mustStop, tried: new Set(), storageFailures: 0 };
  while (!mustStop()) {
    const data = await parts.refresh();
    const batch = photosToReceive(data, round).slice(0, BATCH_SIZE);
    const { session } = data;
    if (!session?.token || batch.length === 0) return;
    const addresses = await askAddresses(parts, session.token, batch);
    if (!addresses) return;
    if (!(await receiveBatch(parts, { batch, addresses, owner: session }, round))) return;
  }
}

interface Batch {
  readonly batch: readonly Wanted[];
  readonly addresses: ReadonlyMap<string, string>;
  readonly owner: PhoneSession;
}

/** False when there is no reason to go on with the next batch. */
async function receiveBatch(
  parts: PhotoParts,
  { batch, addresses, owner }: Batch,
  round: Round,
): Promise<boolean> {
  const { room } = round.memory;
  for (const photo of batch) {
    if (round.mustStop()) return false;
    // The others of the batch may not fit any more.
    if (round.memory.room !== room) return true;
    round.tried.add(photo.id);
    const address = addresses.get(photo.id);
    if (address === undefined) continue;
    if (!(await receivePhoto(parts, { photo, address, owner }, round))) return false;
  }
  return true;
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

function photosToReceive(data: PhoneData, { tried, memory }: Round): Wanted[] {
  const herd = shownHerd(data);
  if (!herd) return [];
  const here = new Set(data.photos.map(({ id }) => id));
  const covers = new Map([
    ...(herd.farmCoverId ? [[herd.farmCoverId, FARM] as const] : []),
    ...coversOf(herd, here, memory.skipped),
  ]);
  const withPhoto = new Set(
    herd.photos.filter(({ id }) => here.has(id)).map(({ animalId }) => animalId),
  );
  // Only one already sent can give its place.
  if (data.photos.some(({ isFarmCover, state }) => isFarmCover && state === 'sent')) {
    withPhoto.add(FARM);
  }
  const opened = herd.photos
    .filter(({ animalId, uploadedAt }) => animalId === data.recentIds[0] && uploadedAt !== null)
    .map((photo) => ({ id: photo.id, order: eventOrder(photo.takenOn, photo) }))
    .toSorted(latestFirst)
    .map(({ id }) => id);
  return [...new Set([...opened, ...covers.keys()])]
    .filter((id) => !here.has(id) && !tried.has(id) && !memory.skipped.has(id))
    .map((id) => ({ id, coverOf: covers.get(id) ?? null }))
    .filter(({ coverOf }) => {
      if (memory.room === 'any') return true;
      return coverOf !== null && (memory.room === 'covers' || withPhoto.has(coverOf));
    });
}

/**
 * The cover of each animal on the farm, and then of those that left. While one was not sent, or
 * cannot be opened, it is the next.
 */
function coversOf(
  herd: PullResponse,
  here: ReadonlySet<string>,
  skipped: ReadonlySet<string>,
): ReadonlyMap<string, string> {
  const canBeSeen = ({ id, uploadedAt }: AnimalPhoto) =>
    here.has(id) || (uploadedAt !== null && !skipped.has(id));
  return new Map(
    herd.animals
      .toSorted((a, b) => Number(a.exit !== null) - Number(b.exit !== null))
      .flatMap(({ id }) => {
        const records = recordsOf(herd, id);
        const cover = records && coverAmong(records, canBeSeen);
        return cover ? [[cover.id, id] as const] : [];
      }),
  );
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
    round.memory.skipped.add(photo.id);
    return true;
  }
  if (!(await keep(parts, photo, { full: answer.value, small }, owner))) {
    round.memory.skipped.add(photo.id);
    round.memory.room = photo.coverOf === null ? 'covers' : 'newer-covers';
  }
  await parts.refresh();
  return true;
}

/**
 * False when it does not fit. A cover may take the place of photos that are not, and then of the
 * cover before it. The store already puts the photo of the farm in the place of the one before.
 */
async function keep(
  { store }: PhotoParts,
  { id, coverOf }: Wanted,
  files: PhotoFiles,
  owner: PhoneSession,
): Promise<boolean> {
  const write = (replaced?: string | null) => store.keepReceived(id, files, owner, replaced);
  const room = { bytes: files.full.size + files.small.size, canRemoveCovers: false };
  if (coverOf === null) return fits(write);
  if (await fits(() => withRoom(store, () => write(), room))) return true;
  return coverOf !== FARM && (await fits(async () => write(await coverBefore(store, coverOf))));
}

async function coverBefore(store: PhoneStore, animalId: string): Promise<string | null> {
  const data = await store.load();
  const herd = shownHerd(data);
  return herd && coverHere(herd, data.photos, animalId);
}

async function fits(write: () => Promise<void>): Promise<boolean> {
  try {
    await write();
    return true;
  } catch (error) {
    if (!isFull(error)) throw error;
    logger.info('There is no space for a photo of the family');
    return false;
  }
}
