import type { PullResponse } from '@family-herd/contracts/sync';
import type { HerdErrorCode } from '@family-herd/domain/herd';

import { localDateOf } from '@/herd/dates';
import type { RecordProblem, Sending } from '@/herd/herd-context';
import { withRecent } from '@/herd/herd-reading';
import { operationAnimalLabel } from '@/herd/operation-animal';
import type { HerdOperation } from '@/herd/operations';
import { recordAll } from '@/herd/recorder';
import { replay } from '@/herd/replay';
import { logger } from '@/lib/logger';
import { newId } from '@/lib/new-id';

import type { PhoneData, PhoneSession, PhoneStore, StoredNotice } from './phone-store';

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
  private readonly now: () => Date;
  private readonly listeners = new Set<() => void>();
  private state = CLOSED;

  constructor(store: PhoneStore, now: () => Date) {
    this.store = store;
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
    return null;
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
    const waiting = queue.filter(({ state }) => state === 'waiting');
    this.state = {
      isOpen: true,
      session,
      herd: herdOf(data),
      recentIds,
      notices,
      sending: { status: waiting.length > 0 ? 'waiting' : 'sent', count: waiting.length },
    };
    this.listeners.forEach((listener) => {
      listener();
    });
    return data;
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

function herdOf({ herd, session, queue }: PhoneData): PullResponse | null {
  if (!herd || !session) return null;
  return replay(
    herd,
    queue.map(({ operation }) => operation),
    session.person.id,
  );
}
