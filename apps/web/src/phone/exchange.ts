import type { PushResponse } from '@family-herd/contracts/sync';

import { animalLabel } from '@/herd/animal-labels';
import type { RecordedOperation } from '@/herd/operations';

import type { ApiClient, FailureReason } from './api-client';
import type { PhoneData, PhoneStore, QueueEntry, Settlement } from './phone-store';
import { shownHerd } from './shown-herd';
import { withRoom } from './with-room';

/** What the phone asks of the server. */
export type SyncApi = Pick<ApiClient, 'signIn' | 'push' | 'pull'>;

export type ExchangeOutcome = 'done' | 'unreachable' | 'failed' | 'signed-out';

interface Parts {
  readonly store: PhoneStore;
  readonly api: SyncApi;
  /** Reads the phone and shows it: what is already known appears before the end. */
  readonly refresh: () => Promise<PhoneData>;
}

/** The most that the server accepts at once. */
const BATCH_SIZE = 50;
const MAX_PULLS = 3;

/**
 * Sends what waits and receives the farm. It receives even when the server could not process a
 * record, so that record does not leave the phone without the news of the family.
 */
export async function exchange(parts: Parts): Promise<ExchangeOutcome> {
  const sent = await sendAll(parts);
  if (sent === 'unreachable' || sent === 'signed-out') return sent;
  const received = await receiveFarm(parts);
  // Without internet halfway, what the server could not process is still the news.
  const isSentWorse = received === 'done' || (received === 'unreachable' && sent === 'failed');
  return isSentWorse ? sent : received;
}

async function sendAll(parts: Parts): Promise<ExchangeOutcome> {
  for (;;) {
    const data = await parts.refresh();
    const token = data.session?.token;
    if (!token) return 'signed-out';
    const batch = data.queue.filter(({ state }) => state === 'waiting').slice(0, BATCH_SIZE);
    if (batch.length === 0) return 'done';
    const answer = await parts.api.push(
      token,
      batch.map(({ operation }) => operation),
    );
    if (!answer.ok) return problemOf(parts, answer.reason, token);
    const settlements = settlementsOf(batch, answer.value.results, data);
    await withRoom(parts.store, () => parts.store.settle(settlements));
    // The rest waits for the next time: a record that always fails would never let this end.
    if (settlements.length < batch.length) return 'failed';
  }
}

async function receiveFarm(parts: Parts): Promise<ExchangeOutcome> {
  for (let pulls = 0; pulls < MAX_PULLS; pulls++) {
    const asked = await parts.refresh();
    const token = asked.session?.token;
    if (!token) return 'signed-out';
    const answer = await parts.api.pull(token);
    if (!answer.ok) return problemOf(parts, answer.reason, token);
    const isReceived = await withRoom(parts.store, () => parts.store.receive(answer.value, asked));
    await parts.refresh();
    if (isReceived) return 'done';
  }
  return 'failed';
}

async function problemOf(
  { store, refresh }: Parts,
  reason: FailureReason,
  token: string,
): Promise<ExchangeOutcome> {
  if (reason === 'unreachable') return 'unreachable';
  if (reason !== 'unauthenticated') return 'failed';
  await withRoom(store, () => store.endSession(token));
  await refresh();
  return 'signed-out';
}

/** What to do with each entry that has an answer. The answers come with the id, in any order. */
function settlementsOf(
  batch: readonly QueueEntry[],
  results: PushResponse['results'],
  data: PhoneData,
): Settlement[] {
  return batch.flatMap(({ seq, operation, animal }) => {
    const result = results.find(({ operationId }) => operationId === operation.id);
    if (!result) return [];
    if (result.status === 'rejected') {
      return { seq, isApplied: false, notices: [{ operation, animal, code: result.code }] };
    }
    const notices = result.warnings.map(({ code, animalId }) => ({
      operation,
      animal: labelAfter(operation, animalId, data) ?? animal,
      code,
    }));
    return { seq, isApplied: true, notices };
  });
}

/**
 * The new tag was not accepted, so it cannot be how the animal is called. A change keeps the one
 * that the family already had; in the other operations the animal stays without any.
 */
function labelAfter({ type }: RecordedOperation, animalId: string, data: PhoneData): string | null {
  const animals = shownHerd(data)?.animals ?? [];
  const animal = animals.find(({ id }) => id === animalId);
  if (!animal) return null;
  const mother = animals.find(({ id }) => id === animal.motherId) ?? null;
  const before = data.herd?.animals.find(({ id }) => id === animalId)?.earTag ?? null;
  return animalLabel({ ...animal, earTag: type === 'updateAnimal' ? before : null }, mother);
}
