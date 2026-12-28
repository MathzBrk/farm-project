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
      await this.store.saveRecent(withRecent(this.state.recentIds, animalId));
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
      return await exchange({ store, api, refresh: () => this.refresh() });
    } catch (error) {
      logger.error('Could not use the phone while sending', { error });
      return 'failed';
    }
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
