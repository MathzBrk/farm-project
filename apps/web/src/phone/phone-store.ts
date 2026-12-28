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
}

const ONLY = 'current';

interface PhoneSchema extends DBSchema {
  session: { key: typeof ONLY; value: PhoneSession };
  herd: { key: typeof ONLY; value: Receipt };
  recent: { key: typeof ONLY; value: readonly string[] };
  outbox: { key: number; value: Omit<QueueEntry, 'seq'> & { readonly seq?: number } };
  notices: { key: number; value: NewNotice & { readonly id?: number } };
}

type StoreName = 'session' | 'herd' | 'recent' | 'outbox' | 'notices';
type Writing = IDBPTransaction<PhoneSchema, StoreName[], 'readwrite'>;

const STORES: StoreName[] = ['session', 'herd', 'recent', 'outbox', 'notices'];
const VERSION = 1;

/** The records on the phone. Each method is one transaction: all of it is written, or nothing. */
export class PhoneStore {
  private connection: Promise<IDBPDatabase<PhoneSchema>> | null = null;

  async load(): Promise<PhoneData> {
    const tx = (await this.connect()).transaction(STORES);
    const [session, receipt, recentIds, queue, notices] = await Promise.all([
      tx.objectStore('session').get(ONLY),
      tx.objectStore('herd').get(ONLY),
      tx.objectStore('recent').get(ONLY),
      tx.objectStore('outbox').getAll(),
      tx.objectStore('notices').getAll(),
      tx.done,
    ]);
    return {
      session: session ?? null,
      // An older version of the app may have written it: then it is received again.
      herd: pullResponseSchema.safeParse(receipt?.farm).data ?? null,
      receiptId: receipt?.id ?? null,
      recentIds: recentIds ?? [],
      // The browser fills in the key of both when it writes them.
      queue: queue as QueueEntry[],
      notices: notices as StoredNotice[],
    };
  }

  /**
   * Puts them at the end of the queue of `owner`. It ends only when they are on the disk, and
   * fails if someone else entered from another tab: the queue is of who is on the phone.
   */
  async add(entries: readonly NewEntry[], owner: PhoneSession): Promise<void> {
    await this.write(async (tx) => {
      const session = await tx.objectStore('session').get(ONLY);
      if (!session || !isSameOwner(session, owner)) {
        throw new Error('Someone else is on this phone now');
      }
      const outbox = tx.objectStore('outbox');
      for (const entry of entries) await outbox.add({ ...entry, state: 'waiting' });
    });
  }

  /**
   * Another tab may have settled the same entry already. A refusal is then not repeated. The
   * warnings of an accepted one are kept: the server gives them only once, to one of the tabs.
   */
  async settle(settlements: readonly Settlement[]): Promise<void> {
    await this.write(async (tx) => {
      const outbox = tx.objectStore('outbox');
      for (const { seq, isApplied, notices } of settlements) {
        const entry = await outbox.get(seq);
        const isWaiting = entry?.state === 'waiting';
        if (!isWaiting && !isApplied) continue;
        if (isWaiting && isApplied) await outbox.put({ ...entry, state: 'applied' });
        if (!isApplied) await outbox.delete(seq);
        for (const notice of notices) await tx.objectStore('notices').add(notice);
      }
    });
  }

  /**
   * `asked` is what the phone had when it asked for this farm. The records applied until then are
   * in it, so they leave the queue. False when another tab received a farm in the meantime: this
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
      return true;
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
        if (queue.some(({ state }) => state === 'waiting')) return false;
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
      abort(tx);
      throw error;
    }
  }

  /** The browser can close it at any time, as when the phone has little memory. */
  private connect(): Promise<IDBPDatabase<PhoneSchema>> {
    const forget = () => {
      this.connection = null;
    };
    this.connection ??= openDB<PhoneSchema>('family-herd', VERSION, {
      upgrade(db) {
        for (const name of ['session', 'herd', 'recent'] as const) db.createObjectStore(name);
        db.createObjectStore('outbox', { keyPath: 'seq', autoIncrement: true });
        db.createObjectStore('notices', { keyPath: 'id', autoIncrement: true });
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

const isSameOwner = (one: PhoneSession, other: PhoneSession) =>
  one.person.id === other.person.id && one.farm.id === other.farm.id;

function abort(tx: Writing): void {
  try {
    tx.abort();
  } catch {
    // It had already failed by itself, which also writes nothing.
  }
}
