import type { SignInResponse } from '@family-herd/contracts/access';
import {
  type PullResponse,
  pullResponseSchema,
  type RejectionCode,
  type WarningCode,
} from '@family-herd/contracts/sync';
import { type DBSchema, type IDBPDatabase, type IDBPTransaction, openDB } from 'idb';

import type { RecordedOperation } from '@/herd/operations';
import { newId } from '@/lib/new-id';
import type { PhotoFiles } from '@/lib/reduce-image';

/** Who is on this phone. Without a token the session ended, but the records are still theirs. */
export interface PhoneSession {
  readonly token: string | null;
  readonly person: SignInResponse['person'];
  readonly farm: SignInResponse['farm'];
}

/** A record on its way to the server, with its animal as the person saw it when recording. */
export interface NewEntry {
  readonly operation: RecordedOperation;
  readonly animal: string;
}

export interface QueueEntry extends NewEntry {
  readonly seq: number;
  /** `applied`: the server accepted it, but the last farm received does not have it yet. */
  readonly state: 'waiting' | 'applied';
}

interface NewNotice extends NewEntry {
  readonly code: RejectionCode | WarningCode;
}

/** Something that the server did not accept as it was recorded, until the person reads it. */
export interface StoredNotice extends NewNotice {
  readonly id: number;
}

/** A photo whose files are on this phone. */
export interface StoredPhoto {
  readonly id: string;
  /** `waiting`: only this phone has it. */
  readonly state: 'waiting' | 'sent';
  /** The bytes that it takes. */
  readonly size: number;
  /**
   * It is the photo of the farm, which has no record: these are the only files of a new one. At
   * most one waits and one was sent.
   */
  readonly isFarmCover?: true;
}

/** Not a `Blob`: some versions of Safari fail to store or read one. */
interface StoredImage {
  readonly id: string;
  readonly bytes: ArrayBuffer;
  readonly type: string;
}

/** What the server answered about one entry of the queue. */
export interface Settlement {
  readonly seq: number;
  readonly isApplied: boolean;
  readonly notices: readonly NewNotice[];
}

/** The farm, and the id of this receipt: another tab may receive a newer one meanwhile. */
interface Receipt {
  readonly id: string;
  readonly farm: unknown;
}

export interface PhoneData {
  readonly session: PhoneSession | null;
  /** The last farm received. Null when there is none, or when this version cannot read it. */
  readonly herd: PullResponse | null;
  /** Which receipt that farm came from, also when it cannot be read. */
  readonly receiptId: string | null;
  readonly recentIds: readonly string[];
  readonly queue: readonly QueueEntry[];
  readonly notices: readonly StoredNotice[];
  /** Oldest first. The images are read apart, only when needed. */
  readonly photos: readonly StoredPhoto[];
}

const ONLY = 'current';

interface PhoneSchema extends DBSchema {
  session: { key: typeof ONLY; value: PhoneSession };
  herd: { key: typeof ONLY; value: Receipt };
  recent: { key: typeof ONLY; value: readonly string[] };
  outbox: { key: number; value: Omit<QueueEntry, 'seq'> & { readonly seq?: number } };
  notices: { key: number; value: NewNotice & { readonly id?: number } };
  photos: { key: string; value: StoredPhoto };
  smallPhotos: { key: string; value: StoredImage };
  photoFiles: { key: string; value: StoredImage };
}

const PHOTO_STORES = ['photos', 'smallPhotos', 'photoFiles'] as const;
const RECORD_STORES = ['session', 'herd', 'recent', 'outbox', 'notices'] as const;
type StoreName = (typeof PHOTO_STORES | typeof RECORD_STORES)[number];
type Writing = IDBPTransaction<PhoneSchema, StoreName[], 'readwrite'>;

const STORES: StoreName[] = [...RECORD_STORES, ...PHOTO_STORES];
const VERSION = 2;

/** The records on the phone. Each method is one transaction: all of it is written, or nothing. */
export class PhoneStore {
  private connection: Promise<IDBPDatabase<PhoneSchema>> | null = null;

  async load(): Promise<PhoneData> {
    const tx = (await this.connect()).transaction([...RECORD_STORES, 'photos']);
    const [session, receipt, recentIds, queue, notices, photos] = await Promise.all([
      tx.objectStore('session').get(ONLY),
      tx.objectStore('herd').get(ONLY),
      tx.objectStore('recent').get(ONLY),
      tx.objectStore('outbox').getAll(),
      tx.objectStore('notices').getAll(),
      // The ids have the moment in them, so this is the order in which they were chosen.
      tx.objectStore('photos').getAll(),
      tx.done,
    ]);
    return {
      session: session ?? null,
      herd: readableFarm(receipt),
      receiptId: receipt?.id ?? null,
      recentIds: recentIds ?? [],
      // The browser fills in the key of both when it writes them.
      queue: queue as QueueEntry[],
      notices: notices as StoredNotice[],
      photos,
    };
  }

  /** The small image of each photo of this phone, by id, except those that are already `known`. */
  async readSmallPhotos(
    known: Pick<ReadonlySet<string>, 'has'> = new Set(),
  ): Promise<ReadonlyMap<string, Blob>> {
    const { store } = (await this.connect()).transaction('smallPhotos');
    const photoIds = await store.getAllKeys();
    const images = await Promise.all(
      photoIds.filter((id) => !known.has(id)).map((id) => store.get(id)),
    );
    return new Map(images.flatMap((image) => (image ? [[image.id, blobOf(image)]] : [])));
  }

  async readPhotoFile(photoId: string): Promise<Blob | null> {
    const image = await (await this.connect()).get('photoFiles', photoId);
    return image ? blobOf(image) : null;
  }

  /**
   * Puts them at the end of the queue of `owner`, with the files of the photos registered in
   * them, by id. A photo deleted by one of them loses its files at once. It ends only when
   * everything is on the disk, and fails if someone else entered from another tab: the queue is of
   * who is on the phone.
   */
  async add(
    entries: readonly NewEntry[],
    owner: PhoneSession,
    photos: ReadonlyMap<string, PhotoFiles> = new Map(),
  ): Promise<void> {
    // Before the transaction, which would end while this waits.
    const images = await Promise.all([...photos].map(imagesOf));
    await this.write(async (tx) => {
      await checkOwner(tx, owner);
      const outbox = tx.objectStore('outbox');
      for (const entry of entries) {
        await outbox.add({ ...entry, state: 'waiting' });
        // A photo that was deleted has nothing left to send or to show.
        if (entry.operation.type === 'voidRecord') {
          await removePhoto(tx, entry.operation.data.recordId);
        }
      }
      for (const photo of images) await putPhoto(tx, photo, { state: 'waiting' });
    });
  }

  /**
   * Keeps the photo that `owner` chose for the farm, in the place of one that still waits. The
   * one that the family has stays until this one is sent. It fails as `add` does.
   */
  async addFarmCover(photoId: string, files: PhotoFiles, owner: PhoneSession): Promise<void> {
    const images = await imagesOf([photoId, files]);
    await this.write(async (tx) => {
      await checkOwner(tx, owner);
      await removeFarmCovers(tx, 'waiting');
      await putPhoto(tx, images, { state: 'waiting', isFarmCover: true });
    });
  }

  /** The server will never accept it. Nothing changes if another was chosen in the meantime. */
  async removeFarmCover(photoId: string): Promise<void> {
    await this.write(async (tx) => {
      const photo = await tx.objectStore('photos').get(photoId);
      if (photo?.isFarmCover && photo.state === 'waiting') await removePhoto(tx, photoId);
    });
  }

  /**
   * Another tab may have settled the same entry already. A refusal is then not repeated. The
   * warnings of an accepted one are kept: the server gives them only once, to one of the tabs.
   */
  async settle(settlements: readonly Settlement[]): Promise<void> {
    await this.write(async (tx) => {
      for (const settlement of settlements) await settleOne(tx, settlement);
    });
  }

  /**
   * `asked` is what the phone had when it asked for this farm. The records applied until then are
   * in it, so they leave the queue. A photo that is neither in it nor in the queue was deleted by
   * someone, so its files leave too. False when another tab received a farm in the meantime: this
   * one may be older, and has to be asked for again.
   */
  async receive(farm: PullResponse, asked: PhoneData): Promise<boolean> {
    return this.write(async (tx) => {
      const session = await tx.objectStore('session').get(ONLY);
      if (session?.farm.id !== farm.farm.id) return false;
      const before = await tx.objectStore('herd').get(ONLY);
      if ((before?.id ?? null) !== asked.receiptId) return false;
      await tx.objectStore('herd').put({ id: newId(), farm }, ONLY);
      for (const { seq, state } of asked.queue) {
        if (state === 'applied') await tx.objectStore('outbox').delete(seq);
      }
      await removeDeletedPhotos(tx, farm);
      return true;
    });
  }

  /**
   * The family has it now. Nothing changes if it was deleted or replaced in the meantime, or if
   * another tab marked it. The photo of the farm takes the place of the one before.
   */
  async markSent(photoId: string): Promise<void> {
    await this.write(async (tx) => {
      const photo = await tx.objectStore('photos').get(photoId);
      if (photo?.state !== 'waiting') return;
      if (photo.isFarmCover) {
        await removeFarmCovers(tx, 'sent');
        await changeFarmCover(tx, photoId);
      }
      await tx.objectStore('photos').put({ ...photo, state: 'sent' });
    });
  }

  /**
   * Keeps a photo of the family. Nothing if, while it arrived, someone else entered from another
   * tab or the photo was deleted. `replaced`: a photo that leaves at the same time, so it stays if
   * the new one does not fit. The photo of the farm always takes the place of the one before.
   */
  async keepReceived(
    photoId: string,
    files: PhotoFiles,
    owner: PhoneSession,
    replaced: string | null = null,
  ): Promise<void> {
    const photo = await imagesOf([photoId, files]);
    await this.write(async (tx) => {
      const session = await tx.objectStore('session').get(ONLY);
      if (!session || !isSameOwner(session, owner)) return;
      if (await tx.objectStore('photos').get(photoId)) return;
      const farm = readableFarm(await tx.objectStore('herd').get(ONLY));
      if (farm?.farmCoverId === photoId) {
        await removeFarmCovers(tx, 'sent');
        await putPhoto(tx, photo, { state: 'sent', isFarmCover: true });
        return;
      }
      if (!(await isInFarm(tx, farm, photoId))) return;
      const before = replaced === null ? undefined : await tx.objectStore('photos').get(replaced);
      if (before?.state === 'sent') await removePhoto(tx, before.id);
      await putPhoto(tx, photo, { state: 'sent' });
    });
  }

  /**
   * Removes these photos, in order, until `bytes` are free, and answers whether any was removed.
   * One that waits is never removed: only this phone has it.
   */
  async makeRoom(photoIds: readonly string[], bytes: number): Promise<boolean> {
    return this.write(async (tx) => {
      let freed = 0;
      for (const photoId of photoIds) {
        if (freed >= bytes) break;
        const photo = await tx.objectStore('photos').get(photoId);
        if (photo?.state !== 'sent') continue;
        await removePhoto(tx, photoId);
        freed += photo.size;
      }
      return freed > 0;
    });
  }

  /**
   * Starts a session. The data of someone else is cleared, with the notices nobody read. While
   * something of theirs waits to be sent, nothing changes and the answer is false.
   */
  async signIn(session: PhoneSession): Promise<boolean> {
    return this.write(async (tx) => {
      const before = await tx.objectStore('session').get(ONLY);
      if (before && !isSameOwner(before, session)) {
        const queue = await tx.objectStore('outbox').getAll();
        const photos = await tx.objectStore('photos').getAll();
        if ([...queue, ...photos].some(({ state }) => state === 'waiting')) return false;
        for (const name of STORES) await tx.objectStore(name).clear();
      }
      await tx.objectStore('session').put(session, ONLY);
      return true;
    });
  }

  /** Only if it is still this token: the person may have entered again in the meantime. */
  async endSession(token: string): Promise<void> {
    await this.write(async (tx) => {
      const session = await tx.objectStore('session').get(ONLY);
      if (session?.token !== token) return;
      await tx.objectStore('session').put({ ...session, token: null }, ONLY);
    });
  }

  async dismiss(noticeId: number): Promise<void> {
    await this.write((tx) => tx.objectStore('notices').delete(noticeId));
  }

  /** The last animals that `owner` opened. If someone else entered from another tab, nothing. */
  async saveRecent(animalIds: readonly string[], owner: PhoneSession): Promise<void> {
    await this.write(async (tx) => {
      const session = await tx.objectStore('session').get(ONLY);
      if (!session || !isSameOwner(session, owner)) return;
      await tx.objectStore('recent').put(animalIds, ONLY);
    });
  }

  private async write<T>(work: (tx: Writing) => Promise<T>): Promise<T> {
    const db = await this.connect();
    const tx = db.transaction(STORES, 'readwrite', { durability: 'strict' });
    // The failure is thrown below; without this, the browser reports it a second time.
    tx.done.catch(() => undefined);
    try {
      const result = await work(tx);
      await tx.done;
      return result;
    } catch (error) {
      // On a full phone, the write that was cut only says so: the reason is in the transaction.
      const reason = tx.error ?? error;
      abort(tx);
      throw reason;
    }
  }

  /** The browser can close it at any time, as when the phone has little memory. */
  private connect(): Promise<IDBPDatabase<PhoneSchema>> {
    const forget = () => {
      this.connection = null;
    };
    this.connection ??= openDB<PhoneSchema>('family-herd', VERSION, {
      upgrade(db, before) {
        if (before < 1) {
          for (const name of ['session', 'herd', 'recent'] as const) db.createObjectStore(name);
          db.createObjectStore('outbox', { keyPath: 'seq', autoIncrement: true });
          db.createObjectStore('notices', { keyPath: 'id', autoIncrement: true });
        }
        if (before < 2) {
          for (const name of PHOTO_STORES) db.createObjectStore(name, { keyPath: 'id' });
        }
      },
      // Another tab has a newer version of the app, and cannot open until this one closes.
      blocking(_current, _blocked, event) {
        forget();
        (event.target as IDBDatabase).close();
      },
      terminated: forget,
    }).catch((error: unknown) => {
      forget();
      throw error;
    });
    return this.connection;
  }
}

interface PhotoImages {
  readonly full: StoredImage;
  readonly small: StoredImage;
}

async function imagesOf([id, files]: readonly [string, PhotoFiles]): Promise<PhotoImages> {
  const { full, small } = files;
  return {
    full: { id, bytes: await full.arrayBuffer(), type: full.type },
    small: { id, bytes: await small.arrayBuffer(), type: small.type },
  };
}

const blobOf = ({ bytes, type }: StoredImage) => new Blob([bytes], { type });

async function putPhoto(
  tx: Writing,
  { full, small }: PhotoImages,
  row: Pick<StoredPhoto, 'state' | 'isFarmCover'>,
): Promise<void> {
  const size = full.bytes.byteLength + small.bytes.byteLength;
  await tx.objectStore('photos').put({ ...row, id: full.id, size });
  await tx.objectStore('smallPhotos').put(small);
  await tx.objectStore('photoFiles').put(full);
}

async function settleOne(tx: Writing, { seq, isApplied, notices }: Settlement): Promise<void> {
  const outbox = tx.objectStore('outbox');
  const entry = await outbox.get(seq);
  const isWaiting = entry?.state === 'waiting';
  if (!isWaiting && !isApplied) return;
  if (isWaiting && isApplied) await outbox.put({ ...entry, state: 'applied' });
  if (isWaiting && !isApplied) await removeRefused(tx, seq, entry);
  for (const notice of notices) await tx.objectStore('notices').add(notice);
}

/** The photo of a refused record will never be sent. */
async function removeRefused(tx: Writing, seq: number, { operation }: NewEntry): Promise<void> {
  await tx.objectStore('outbox').delete(seq);
  if (operation.type === 'registerPhoto') await removePhoto(tx, operation.data.photoId);
}

async function removePhoto(tx: Writing, photoId: string): Promise<void> {
  for (const name of PHOTO_STORES) await tx.objectStore(name).delete(photoId);
}

async function removeFarmCovers(tx: Writing, state: StoredPhoto['state']): Promise<void> {
  for (const photo of await tx.objectStore('photos').getAll()) {
    if (photo.isFarmCover && photo.state === state) await removePhoto(tx, photo.id);
  }
}

/** An older version of the app may have written it. Then it is null, and received again. */
const readableFarm = (receipt: Receipt | undefined): PullResponse | null =>
  pullResponseSchema.safeParse(receipt?.farm).data ?? null;

/**
 * Writes in the farm what the server just confirmed. The new receipt makes `receive` refuse a
 * farm asked for before, which may still have the photo before.
 */
async function changeFarmCover(tx: Writing, farmCoverId: string): Promise<void> {
  const receipt = await tx.objectStore('herd').get(ONLY);
  if (!receipt) return;
  const readable = readableFarm(receipt);
  // One that this version cannot read stays as it is until the next pull.
  const farm = readable ? { ...readable, farmCoverId } : receipt.farm;
  await tx.objectStore('herd').put({ id: newId(), farm }, ONLY);
}

/** Whether the last farm received has it, and nobody deleted it on this phone since then. */
async function isInFarm(tx: Writing, farm: PullResponse | null, photoId: string): Promise<boolean> {
  const queue = await tx.objectStore('outbox').getAll();
  return (
    farm?.photos.some(({ id }) => id === photoId) === true &&
    !queue.some(
      ({ operation: { type, data } }) => type === 'voidRecord' && data.recordId === photoId,
    )
  );
}

/** The photo of the farm is not among them, and is only changed for another. */
async function removeDeletedPhotos(tx: Writing, { photos }: PullResponse): Promise<void> {
  const known = new Set(photos.map(({ id }) => id));
  for (const { operation } of await tx.objectStore('outbox').getAll()) {
    if (operation.type === 'registerPhoto') known.add(operation.data.photoId);
  }
  for (const { id, isFarmCover } of await tx.objectStore('photos').getAll()) {
    if (!isFarmCover && !known.has(id)) await removePhoto(tx, id);
  }
}

/** Another tab may have let someone else in. */
async function checkOwner(tx: Writing, owner: PhoneSession): Promise<void> {
  const session = await tx.objectStore('session').get(ONLY);
  if (!session || !isSameOwner(session, owner)) {
    throw new Error('Someone else is on this phone now');
  }
}

const isSameOwner = (one: PhoneSession, other: PhoneSession) =>
  one.person.id === other.person.id && one.farm.id === other.farm.id;

function abort(tx: Writing): void {
  try {
    tx.abort();
  } catch {
    // It had already failed by itself, which also writes nothing.
  }
}
