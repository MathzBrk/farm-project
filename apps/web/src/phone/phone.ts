import type { SignInRequest } from '@family-herd/contracts/access';
import type { PullResponse } from '@family-herd/contracts/sync';
import type { HerdErrorCode } from '@family-herd/domain/herd';

import type { PhotosHere } from '@/herd/animal-view';
import { localDateOf } from '@/herd/dates';
import type { RecordProblem, Sending, Waiting } from '@/herd/herd-context';
import { withRecent } from '@/herd/herd-reading';
import { operationAnimalLabel } from '@/herd/operation-animal';
import type { HerdOperation } from '@/herd/operations';
import { recordAll } from '@/herd/recorder';
import { logger } from '@/lib/logger';
import { newId } from '@/lib/new-id';
import type { PhotoFiles } from '@/lib/reduce-image';

import type { FailureReason } from './api-client';
import { exchange, type ExchangeOutcome, type SyncApi } from './exchange';
import { oneTabAtATime } from './one-tab';
import type { PhoneData, PhoneSession, PhoneStore, StoredNotice, StoredPhoto } from './phone-store';
import type { PhotoApi } from './photo-exchange';
import { PhotoSync } from './photo-sync';
import { shownHerd } from './shown-herd';
import { SmallPhotos } from './small-photos';
import { isFull, withRoom } from './with-room';

/** What the screens need to know about this phone. A new object each time something changes. */
export interface PhoneState {
  /** False only until the records of the phone are read for the first time. */
  readonly isOpen: boolean;
  readonly session: PhoneSession | null;
  /** The last farm received, with the records of this phone on top. */
  readonly herd: PullResponse | null;
  readonly photosHere: PhotosHere;
  readonly recentIds: readonly string[];
  readonly notices: readonly StoredNotice[];
  readonly sending: Sending;
}

/** Null when the person entered; otherwise, why not. */
export type SignInProblem =
  /** The link was not used: the records of this phone have to be sent before. */
  | ({ readonly reason: 'send-first' } & Waiting)
  /** The records of `owner` still wait here. The code of the same invitation works later. */
  | ({ readonly reason: 'someone-else'; readonly owner: string } & Waiting)
  | { readonly reason: 'not-saved' | FailureReason };

const CLOSED: PhoneState = {
  isOpen: false,
  session: null,
  herd: null,
  photosHere: { small: new Map(), farmCoverId: null, isReceiving: false },
  recentIds: [],
  notices: [],
  sending: { status: 'sent', count: 0, photoCount: 0 },
};

/** The records of this phone. Everything here works without internet. */
export class Phone {
  private readonly store: PhoneStore;
  private readonly api: SyncApi & PhotoApi;
  private readonly now: () => Date;
  private readonly smallPhotos: SmallPhotos;
  private readonly photoSync: PhotoSync;
  private readonly listeners = new Set<() => void>();
  private state = CLOSED;
  /** Ends with the last time the phone was read. */
  private reading: Promise<unknown> = Promise.resolve();
  /** The sync that is running, if any. */
  private syncing: Promise<void> | null = null;
  private mustGoAgain = false;
  /** Whether the person asked for the sync that is running. */
  private wasAsked = false;
  /** Whether the last sync ended in a way that the person should know about. */
  private hasTrouble = false;

  constructor(store: PhoneStore, api: SyncApi & PhotoApi, now: () => Date) {
    this.store = store;
    this.api = api;
    this.now = now;
    this.smallPhotos = new SmallPhotos(store);
    const refresh = () => this.refresh();
    const discard = (photo: StoredPhoto) => this.discardPhoto(photo);
    this.photoSync = new PhotoSync({ store, api, refresh, discard }, () => {
      this.showPhotoSync();
    });
  }

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  readonly getSnapshot = (): PhoneState => this.state;

  async open(): Promise<void> {
    await this.refresh();
  }

  /** Why these operations would be refused, or null. Saves nothing. */
  check(operations: readonly HerdOperation[]): HerdErrorCode | null {
    const outcome = this.attempt(operations, this.now().toISOString());
    return outcome.ok ? null : outcome.error;
  }

  /** Saves all of them on the phone with the files of their photos, or nothing. */
  async record(
    operations: readonly HerdOperation[],
    photos: ReadonlyMap<string, PhotoFiles> = new Map(),
  ): Promise<RecordProblem | null> {
    const registeredAt = this.now().toISOString();
    const outcome = this.attempt(operations, registeredAt);
    if (!outcome.ok) return outcome.error;
    const entries = operations.map((operation) => ({
      operation: { ...operation, id: newId(), registeredAt },
      animal: this.animalLabelOf(operation, outcome.value),
    }));
    try {
      const add = () => this.store.add(entries, this.owner(), photos);
      await withRoom(this.store, add, { bytes: sizeOf([...photos.values()]) });
    } catch (error) {
      logger.error('Could not save on the phone', { error });
      return photos.size > 0 && isFull(error) ? 'NO_SPACE_FOR_PHOTO' : 'NOT_SAVED';
    }
    await this.refreshIfPossible();
    void this.sync();
    return null;
  }

  /** Saves the new photo of the farm on the phone, in the place of one that was not sent yet. */
  async setFarmCover(
    photoId: string,
    files: PhotoFiles,
  ): Promise<'NO_SPACE_FOR_PHOTO' | 'NOT_SAVED' | null> {
    try {
      const add = () => this.store.addFarmCover(photoId, files, this.owner());
      await withRoom(this.store, add, { bytes: sizeOf([files]) });
    } catch (error) {
      logger.error('Could not save the photo of the farm', { error });
      return isFull(error) ? 'NO_SPACE_FOR_PHOTO' : 'NOT_SAVED';
    }
    await this.refreshIfPossible();
    void this.sync();
    return null;
  }

  /** The file of a photo. Null when it is not on this phone, or cannot be read. */
  async readPhoto(photoId: string): Promise<Blob | null> {
    try {
      return await this.store.readPhotoFile(photoId);
    } catch (error) {
      logger.warn('Could not read a photo', { error });
      return null;
    }
  }

  /** Enters with a link or code, and starts to receive the farm. */
  async signIn(request: SignInRequest): Promise<SignInProblem | null> {
    try {
      // Another tab may have recorded something, and the link works only once.
      await this.refresh();
      const { session, sending } = this.state;
      const { count, photoCount } = sending;
      if (session?.token && count + photoCount > 0) {
        return { reason: 'send-first', count, photoCount };
      }
      const answer = await this.api.signIn(request);
      if (!answer.ok) return { reason: answer.reason };
      // The link works only once, so a full phone must not waste it.
      const isIn = await withRoom(this.store, () => this.store.signIn(answer.value));
      if (!isIn) {
        await this.refresh();
        return this.someoneElse();
      }
    } catch (error) {
      logger.error('Could not save who entered', { error });
      return { reason: 'not-saved' };
    }
    await this.refreshIfPossible();
    void keepForever();
    // What did not fit for the person before may fit now: their photos left the phone.
    this.photoSync.start({ isNewTry: true });
    void this.sync();
    return null;
  }

  /**
   * Sends what waits and receives the farm, one at a time: a call in the middle of another asks
   * for one more round at the end of it. `isAsked`: the person tapped a button, and wants to
   * know if there was no internet. It never fails; the state says how it went. The files of the
   * photos start after it, and it does not wait for them.
   */
  sync({ isAsked = false } = {}): Promise<void> {
    this.wasAsked ||= isAsked;
    this.mustGoAgain = true;
    if (!this.syncing) {
      this.syncing = this.syncUntilDone();
      this.show({});
    }
    return this.syncing;
  }

  async dismiss(noticeId: number): Promise<void> {
    try {
      await this.store.dismiss(noticeId);
      await this.refresh();
    } catch (error) {
      logger.warn('Could not take the notice away', { error });
    }
  }

  /** Remembers it, and receives its photos. To open it again is how a person tries again. */
  async markOpened(animalId: string): Promise<void> {
    if (this.state.recentIds[0] !== animalId) await this.saveOpened(animalId);
    const { herd, photosHere } = this.state;
    const isMissing = herd?.photos.some(
      ({ id, animalId: ofAnimal, uploadedAt }) =>
        ofAnimal === animalId && uploadedAt !== null && !photosHere.small.has(id),
    );
    if (isMissing) this.photoSync.start({ isNewTry: true });
  }

  private async saveOpened(animalId: string): Promise<void> {
    try {
      await this.store.saveRecent(withRecent(this.state.recentIds, animalId), this.owner());
      await this.refresh();
    } catch (error) {
      logger.warn('Could not keep the last animals opened', { error });
    }
  }

  private async syncUntilDone(): Promise<void> {
    let outcome: ExchangeOutcome = 'done';
    while (this.mustGoAgain) {
      this.mustGoAgain = false;
      outcome = await this.exchangeOnce();
    }
    // From here to the end nothing waits, so no call can arrive after the last look above.
    this.hasTrouble = outcome === 'failed' || (outcome === 'unreachable' && this.wasAsked);
    const isAsked = this.wasAsked;
    this.wasAsked = false;
    this.syncing = null;
    // Before showing, so "sending" does not blink between the records and the photos.
    if (outcome === 'done' || outcome === 'failed') this.photoSync.start({ isAsked });
    else this.photoSync.calmDown();
    this.show({});
  }

  private async exchangeOnce(): Promise<ExchangeOutcome> {
    try {
      const { store, api } = this;
      return await oneTabAtATime('sync', () =>
        exchange({ store, api, refresh: () => this.refresh() }),
      );
    } catch (error) {
      logger.error('Could not use the phone while sending', { error });
      return 'failed';
    }
  }

  /**
   * Nobody did anything wrong, so nobody is told: the photo leaves as if deleted. The one of the
   * farm has no record to undo, and the one before it shows again.
   */
  private async discardPhoto({ id: photoId, isFarmCover }: StoredPhoto): Promise<void> {
    logger.error('The server refused the file of a photo', { photoId, isFarmCover });
    if (isFarmCover) {
      await withRoom(this.store, () => this.store.removeFarmCover(photoId));
      return;
    }
    await this.record([{ type: 'voidRecord', data: { recordType: 'photo', recordId: photoId } }]);
  }

  private someoneElse(): SignInProblem {
    const { person } = this.owner();
    const { count, photoCount } = this.state.sending;
    return { reason: 'someone-else', owner: person.name, count, photoCount };
  }

  private attempt(operations: readonly HerdOperation[], registeredAt: string) {
    const { herd } = this.state;
    if (!herd) throw new Error('Nothing can be recorded before the farm is received');
    const today = localDateOf(this.now());
    return recordAll(herd, operations, {
      today,
      registeredBy: this.owner().person.id,
      registeredAt,
    });
  }

  /** A new animal is only in the herd after the operation, and a deleted photo only before. */
  private animalLabelOf(operation: HerdOperation, after: PullResponse): string {
    const herd = operation.type === 'voidRecord' ? this.state.herd : after;
    return operationAnimalLabel(operation, herd ?? after);
  }

  private owner(): PhoneSession {
    if (!this.state.session) throw new Error('Nobody entered on this phone');
    return this.state.session;
  }

  /**
   * Reads the phone again: another tab may have changed it. One at a time, so an older reading
   * never ends after a newer one and hides what it showed.
   */
  private refresh(): Promise<PhoneData> {
    const read = () => this.readPhone();
    const reading = this.reading.then(read, read);
    this.reading = reading;
    return reading;
  }

  private async readPhone(): Promise<PhoneData> {
    const data = await this.store.load();
    const small = await this.smallPhotos.addressesOf(data.photos);
    const { session, recentIds, queue, notices } = data;
    const isWaiting = ({ state }: { readonly state: string }) => state === 'waiting';
    const waiting = {
      count: queue.filter(isWaiting).filter(({ operation }) => operation.type !== 'registerPhoto')
        .length,
      photoCount: data.photos.filter(isWaiting).length,
    };
    const farmCoverId = shownFarmCoverId(data.photos);
    const photosHere = { small, farmCoverId, isReceiving: this.photoSync.isReceiving };
    const herd = shownHerd(data);
    this.show({ isOpen: true, session, herd, photosHere, recentIds, notices }, waiting);
    return data;
  }

  private show(
    change: Partial<Omit<PhoneState, 'sending'>>,
    { count, photoCount }: Waiting = this.state.sending,
  ): void {
    const next = { ...this.state, ...change };
    const status = this.statusOf(next.session, { count, photoCount });
    this.state = { ...next, sending: { status, count, photoCount } };
    this.listeners.forEach((listener) => {
      listener();
    });
  }

  private showPhotoSync(): void {
    const { isReceiving } = this.photoSync;
    this.show({ photosHere: { ...this.state.photosHere, isReceiving } });
  }

  private statusOf(
    session: PhoneSession | null,
    { count, photoCount }: Waiting,
  ): Sending['status'] {
    const photos = photoCount > 0 ? this.photoSync.status : null;
    if (session?.token === null) return 'signed-out';
    if (this.syncing || photos === 'sending') return 'sending';
    if (count + photoCount === 0) return this.hasTrouble ? 'not-received' : 'sent';
    return this.hasTrouble || photos === 'failed' ? 'failed' : 'waiting';
  }

  /** What was written stays written, even if the screen only shows it later. */
  private async refreshIfPossible(): Promise<void> {
    try {
      await this.refresh();
    } catch (error) {
      logger.warn('Could not read the phone again', { error });
    }
  }
}

/** The one that waits or, without one, the one that the family has. */
function shownFarmCoverId(photos: readonly StoredPhoto[]): string | null {
  const covers = photos.filter(({ isFarmCover }) => isFarmCover);
  return (covers.find(({ state }) => state === 'waiting') ?? covers[0])?.id ?? null;
}

const sizeOf = (photos: readonly PhotoFiles[]): number =>
  photos.reduce((sum, { full, small }) => sum + full.size + small.size, 0);

/**
 * Asks the browser not to erase the records when the phone is short of space. It may not have
 * this (it needs HTTPS, and the types do not say so) or refuse it, and the app works the same.
 */
async function keepForever(): Promise<void> {
  try {
    const storage = navigator.storage as StorageManager | undefined;
    const isKept = await storage?.persist();
    logger.info('Asked the browser to keep the records', { isKept: isKept ?? false });
  } catch (error) {
    logger.warn('Could not ask the browser to keep the records', { error });
  }
}
