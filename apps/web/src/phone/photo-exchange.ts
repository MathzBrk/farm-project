import { logger } from '@/lib/logger';

import type { ApiClient, PhotoFailure } from './api-client';
import type { ExchangeOutcome } from './exchange';
import type { PhoneData, PhoneStore, StoredPhoto } from './phone-store';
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
  /** Takes away a photo that the server will never accept. */
  readonly discard: (photo: StoredPhoto) => Promise<unknown>;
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
    const photo = nextToSend(data, tried);
    if (!photo) return outcome;
    tried.add(photo.id);
    const step = await sendAndMark(parts, token, photo);
    if (step === 'unreachable') return 'unreachable';
    if (step === 'signed-out') await withRoom(store, () => store.endSession(token));
    storageFailures = step.startsWith('storage') ? storageFailures + 1 : 0;
    outcome = worst(outcome, step);
  }
  return outcome;
}

/** A photo that this phone cannot read, or mark as sent, must not hold the others. */
async function sendAndMark(parts: PhotoParts, token: string, photo: StoredPhoto): Promise<Step> {
  const { store } = parts;
  try {
    const step = await sendPhoto(parts, token, photo);
    if (step === 'sent') await withRoom(store, () => store.markSent(photo.id));
    if (step === 'refused') await parts.discard(photo);
    return step;
  } catch (error) {
    logger.error('Could not use the phone while sending a photo', { error, photoId: photo.id });
    return 'failed';
  }
}

/**
 * The server only takes the file of a photo that it knows, so the record goes first. One that is
 * no longer in the herd was deleted by someone. The photo of the farm has no record to wait for.
 */
function nextToSend(data: PhoneData, tried: ReadonlySet<string>): StoredPhoto | undefined {
  const known = new Set(shownHerd(data)?.photos.map(({ id }) => id));
  for (const { operation, state } of data.queue) {
    if (operation.type === 'registerPhoto' && state === 'waiting') {
      known.delete(operation.data.photoId);
    }
  }
  return data.photos.find(
    ({ id, state, isFarmCover }) =>
      state === 'waiting' && (isFarmCover === true || known.has(id)) && !tried.has(id),
  );
}

async function sendPhoto(
  { store, api }: PhotoParts,
  token: string,
  { id: photoId, isFarmCover }: StoredPhoto,
): Promise<Step> {
  const address = isFarmCover
    ? await api.farmCoverUploadAddress(token, photoId)
    : await api.photoUploadAddress(token, photoId);
  if (!address.ok) {
    // It arrived the last time, and only the answer was lost.
    return address.reason === 'conflict' ? 'sent' : stepOf(address.reason);
  }
  const file = await store.readPhotoFile(photoId);
  // Deleted or replaced since this round looked.
  if (!file) return 'sent';
  const sending = await api.sendPhotoFile(address.value, file);
  if (!sending.ok) {
    return sending.reason === 'unreachable' ? 'storage-unreachable' : 'storage-failed';
  }
  const confirmation = isFarmCover
    ? await api.confirmFarmCover(token, photoId)
    : await api.confirmPhoto(token, photoId);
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
