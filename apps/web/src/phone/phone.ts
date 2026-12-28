import type { SignInRequest } from '@family-herd/contracts/access';
import type { PullResponse } from '@family-herd/contracts/sync';
import type { HerdErrorCode } from '@family-herd/domain/herd';

import { localDateOf } from '@/herd/dates';
import type { RecordProblem, Sending } from '@/herd/herd-context';
import { withRecent } from '@/herd/herd-reading';
import { operationAnimalLabel } from '@/herd/operation-animal';
import type { HerdOperation } from '@/herd/operations';
import { recordAll } from '@/herd/recorder';
import { logger } from '@/lib/logger';
import { newId } from '@/lib/new-id';

import type { FailureReason } from './api-client';
import { exchange, type ExchangeOutcome, type SyncApi } from './exchange';
import type { PhoneData, PhoneSession, PhoneStore, StoredNotice } from './phone-store';
import { shownHerd } from './shown-herd';

/** What the screens need to know about this phone. A new object each time something changes. */
export interface PhoneState {
  /** False only until the records of the phone are read for the first time. */
  readonly isOpen: boolean;
  readonly session: PhoneSession | null;
  /** The last farm received, with the records of this phone on top. */
  readonly herd: PullResponse | null;
  readonly recentIds: readonly string[];
  readonly notices: readonly StoredNotice[];
  readonly sending: Sending;
}

/** Null when the person entered; otherwise, why not. */
export type SignInProblem =
  /** The link was not used: the records of this phone have to be sent before. */
  | { readonly reason: 'send-first'; readonly count: number }
  /** The records of `owner` still wait here. The code of the same invitation works later. */
  | { readonly reason: 'someone-else'; readonly owner: string; readonly count: number }
  | { readonly reason: 'not-saved' | FailureReason };

const CLOSED: PhoneState = {
  isOpen: false,
  session: null,
  herd: null,
  recentIds: [],
  notices: [],
  sending: { status: 'sent', count: 0 },
};

/** The records of this phone. Everything here works without internet. */
export class Phone {
  private readonly store: PhoneStore;
  private readonly api: SyncApi;
  private readonly now: () => Date;
  private readonly listeners = new Set<() => void>();
  private state = CLOSED;
  /** The sync that is running, if any. */
  private syncing: Promise<void> | null = null;
  private mustGoAgain = false;
  /** Whether the person asked for the sync that is running. */
  private wasAsked = false;
  /** Whether the last sync ended in a way that the person should know about. */
  private hasTrouble = false;

  constructor(store: PhoneStore, api: SyncApi, now: () => Date) {
    this.store = store;
    this.api = api;
    this.now = now;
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

  /** Saves all of them on the phone, or none. */
  async record(operations: readonly HerdOperation[]): Promise<RecordProblem | null> {
    const registeredAt = this.now().toISOString();
    const outcome = this.attempt(operations, registeredAt);
    if (!outcome.ok) return outcome.error;
    const entries = operations.map((operation) => ({
      operation: { ...operation, id: newId(), registeredAt },
      animal: operationAnimalLabel(operation, outcome.value),
    }));
    try {
      await this.store.add(entries, this.owner());
    } catch (error) {
      logger.error('Could not save on the phone', { error });
      return 'NOT_SAVED';
    }
    await this.refreshIfPossible();
    void this.sync();
    return null;
  }

  /** Enters with a link or code, and starts to receive the farm. */
  async signIn(request: SignInRequest): Promise<SignInProblem | null> {
    try {
      // Another tab may have recorded something, and the link works only once.
      await this.refresh();
      const { session, sending } = this.state;
      if (session?.token && sending.count > 0)
        return { reason: 'send-first', count: sending.count };
      const answer = await this.api.signIn(request);
      if (!answer.ok) return { reason: answer.reason };
      if (!(await this.store.signIn(answer.value))) {
        await this.refresh();
        return this.someoneElse();
      }
    } catch (error) {
      logger.error('Could not save who entered', { error });
      return { reason: 'not-saved' };
    }
    await this.refreshIfPossible();
    void keepForever();
    void this.sync();
    return null;
  }

  /**
   * Sends what waits and receives the farm, one at a time: a call in the middle of another asks
   * for one more round at the end of it. `isAsked`: the person tapped a button, and wants to
   * know if there was no internet. It never fails; the state says how it went.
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

  async markOpened(animalId: string): Promise<void> {
    if (this.state.recentIds[0] === animalId) return;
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
    this.wasAsked = false;
    this.syncing = null;
    this.show({});
  }

  private async exchangeOnce(): Promise<ExchangeOutcome> {
    try {
      const { store, api } = this;
      return await oneTabAtATime(() => exchange({ store, api, refresh: () => this.refresh() }));
    } catch (error) {
      logger.error('Could not use the phone while sending', { error });
      return 'failed';
    }
  }

  private someoneElse(): SignInProblem {
    const { person } = this.owner();
    return { reason: 'someone-else', owner: person.name, count: this.state.sending.count };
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

  private owner(): PhoneSession {
    if (!this.state.session) throw new Error('Nobody entered on this phone');
    return this.state.session;
  }

  /** Reads the phone again: another tab may have changed it. */
  private async refresh(): Promise<PhoneData> {
    const data = await this.store.load();
    const { session, recentIds, queue, notices } = data;
    const count = queue.filter(({ state }) => state === 'waiting').length;
    this.show({ isOpen: true, session, herd: shownHerd(data), recentIds, notices }, count);
    return data;
  }

  private show(
    change: Partial<Omit<PhoneState, 'sending'>>,
    count = this.state.sending.count,
  ): void {
    const next = { ...this.state, ...change };
    this.state = { ...next, sending: { status: this.statusOf(next.session, count), count } };
    this.listeners.forEach((listener) => {
      listener();
    });
  }

  private statusOf(session: PhoneSession | null, count: number): Sending['status'] {
    if (session?.token === null) return 'signed-out';
    if (this.syncing) return 'sending';
    if (count > 0) return this.hasTrouble ? 'failed' : 'waiting';
    return this.hasTrouble ? 'not-received' : 'sent';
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

/**
 * Two tabs that send at the same time could deliver an old edit after a newer one. The one that
 * waits reads the queue again when its turn comes. Without HTTPS the browser does not have this.
 */
async function oneTabAtATime<T>(work: () => Promise<T>): Promise<T> {
  const locks = navigator.locks as LockManager | undefined;
  return locks ? await locks.request('sync', work) : await work();
}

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
