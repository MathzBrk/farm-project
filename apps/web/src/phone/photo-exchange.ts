import { logger } from '@/lib/logger';

import type { ApiClient, PhotoFailure } from './api-client';
import type { ExchangeOutcome } from './exchange';
import type { PhoneData, PhoneStore } from './phone-store';
import { shownHerd } from './shown-herd';
import { withRoom } from './with-room';

/** What the phone asks about the files of the photos. */
export type PhotoApi = Pick<
  ApiClient,
  | 'photoUploadAddress'
  | 'confirmPhoto'
  | 'farmCoverUploadAddress'
  | 'confirmFarmCover'
  | 'sendPhotoFile'
  | 'photoAddresses'
  | 'receivePhotoFile'
>;

export interface PhotoParts {
  readonly store: PhoneStore;
  readonly api: PhotoApi;
  /** Reads the phone and shows it. */
  readonly refresh: () => Promise<PhoneData>;
  /** Deletes, for the whole family, a photo that the server will never accept. */
  readonly discard: (photoId: string) => Promise<unknown>;
}

/** How it went with one photo. The storage is another company, so it can fail alone. */
type Step =
  | 'sent'
  | 'refused'
  | 'failed'
  | 'unreachable'
  | 'signed-out'
  | 'storage-failed'
  | 'storage-unreachable';

/** The server answered in `storage-unreachable`, so there is internet. */
export type SendingOutcome = ExchangeOutcome | 'storage-unreachable';

/** One can be the fault of the photo; two in a row are of the storage, or of the signal. */
export const MAX_STORAGE_FAILURES = 2;

/**
 * Sends the photos that wait, one at a time and the oldest first. One that fails keeps waiting,
 * and the next ones still go.
 */
export async function sendPhotos(parts: PhotoParts): Promise<SendingOutcome> {
  const { store } = parts;
  const tried = new Set<string>();
  let storageFailures = 0;
  let outcome: SendingOutcome = 'done';
  while (storageFailures < MAX_STORAGE_FAILURES) {
    const data = await parts.refresh();
    const token = data.session?.token;
    if (!token) return 'signed-out';
    const photoId = nextToSend(data, tried);
    if (photoId === null) return outcome;
    tried.add(photoId);
    const step = await sendAndMark(parts, token, photoId);
    if (step === 'unreachable') return 'unreachable';
    if (step === 'signed-out') await withRoom(store, () => store.endSession(token));
    storageFailures = step.startsWith('storage') ? storageFailures + 1 : 0;
    outcome = worst(outcome, step);
  }
  return outcome;
}

/** A photo that this phone cannot read, or mark as sent, must not hold the others. */
async function sendAndMark(parts: PhotoParts, token: string, photoId: string): Promise<Step> {
  const { store } = parts;
  try {
    const step = await sendPhoto(parts, token, photoId);
    if (step === 'sent') await withRoom(store, () => store.markSent(photoId));
    if (step === 'refused') await parts.discard(photoId);
    return step;
  } catch (error) {
    logger.error('Could not use the phone while sending a photo', { error, photoId });
    return 'failed';
  }
}

/**
 * The server only takes the file of a photo that it knows, so the record goes first. One that is
 * no longer in the herd was deleted by someone.
 */
function nextToSend(data: PhoneData, tried: ReadonlySet<string>): string | null {
  const known = new Set(shownHerd(data)?.photos.map(({ id }) => id));
  for (const { operation, state } of data.queue) {
    if (operation.type === 'registerPhoto' && state === 'waiting') {
      known.delete(operation.data.photoId);
    }
  }
  const next = data.photos.find(
    ({ id, state }) => state === 'waiting' && known.has(id) && !tried.has(id),
  );
  return next?.id ?? null;
}

async function sendPhoto(
  { store, api }: PhotoParts,
  token: string,
  photoId: string,
): Promise<Step> {
  const address = await api.photoUploadAddress(token, photoId);
  if (!address.ok) {
    // It arrived the last time, and only the answer was lost.
    return address.reason === 'conflict' ? 'sent' : stepOf(address.reason);
  }
  const file = await store.readPhotoFile(photoId);
  // Deleted since this round looked.
  if (!file) return 'sent';
  const sending = await api.sendPhotoFile(address.value, file);
  if (!sending.ok) {
    return sending.reason === 'unreachable' ? 'storage-unreachable' : 'storage-failed';
  }
  const confirmation = await api.confirmPhoto(token, photoId);
  if (confirmation.ok) return 'sent';
  return confirmation.reason === 'refused' ? 'refused' : stepOf(confirmation.reason);
}

/** Here a `conflict` means that the file did not arrive, so it has to be sent again. */
function stepOf(reason: PhotoFailure): Step {
  if (reason === 'unreachable') return 'unreachable';
  return reason === 'unauthenticated' ? 'signed-out' : 'failed';
}

function worst(outcome: SendingOutcome, step: Step): SendingOutcome {
  if (outcome === 'failed' || step === 'failed' || step === 'storage-failed') return 'failed';
  return step === 'storage-unreachable' ? step : outcome;
}
