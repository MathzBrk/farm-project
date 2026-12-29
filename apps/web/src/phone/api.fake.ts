import type { SignInResponse } from '@family-herd/contracts/access';
import type { PullResponse, PushResponse, SyncOperation } from '@family-herd/contracts/sync';

import { localDateOf } from '@/herd/dates';
import type { RecordedOperation } from '@/herd/operations';
import { recordAll } from '@/herd/recorder';

import type { FailureReason } from './api-client';
import type { SyncApi } from './exchange';

type Answers = { readonly [K in keyof SyncApi]: Awaited<ReturnType<SyncApi[K]>> };
type Failure = Extract<Answers['pull'], { ok: false }>;
type Result = PushResponse['results'][number];

const fail = (reason: FailureReason): Failure => ({ ok: false, reason });

/** A server in memory, shared by the phones of a test. It records with the rules of the herd. */
export class FakeApi implements SyncApi {
  farm: PullResponse;
  /** Who each token belongs to. */
  readonly sessions = new Map<string, SignInResponse>();
  /** Who each code or link lets in, once. */
  readonly invitations = new Map<string, SignInResponse>();
  /** The operations of each request that arrived, in order. */
  readonly pushes: SyncOperation[][] = [];
  pullCount = 0;

  /** Why everything fails from now on, or null. */
  problem: FailureReason | null = null;
  pullProblem: FailureReason | null = null;
  /** The server records them, but the phone never hears about it. */
  losesNextAnswer = false;
  /** Something unexpected fails at this operation: there is no answer from it on. */
  failsAt: string | null = null;
  /** Runs before the next push arrives, as on a slow connection. */
  beforePush: (() => Promise<unknown>) | null = null;
  /** Runs in the middle of the next pull, after the farm was read. */
  duringPull: (() => Promise<unknown>) | null = null;

  /** The first result of each operation, by its id. */
  private readonly results = new Map<string, Result>();
  /** The records that someone undid: undone again, nothing changes and nobody is told. */
  private readonly undone = new Set<string>();

  constructor(farm: PullResponse, session: SignInResponse) {
    this.farm = farm;
    this.sessions.set(session.token, session);
  }

  signIn(request: { link: string } | { code: string }): Promise<Answers['signIn']> {
    if (this.problem) return Promise.resolve(fail(this.problem));
    const secret = 'link' in request ? request.link : request.code;
    const session = this.invitations.get(secret);
    if (!session) return Promise.resolve(fail('unauthenticated'));
    this.invitations.delete(secret);
    this.sessions.set(session.token, session);
    return Promise.resolve({ ok: true, value: session });
  }

  async push(token: string, operations: readonly SyncOperation[]): Promise<Answers['push']> {
    const { beforePush } = this;
    this.beforePush = null;
    await beforePush?.();
    const session = this.sessions.get(token);
    if (this.problem) return fail(this.problem);
    if (!session) return fail('unauthenticated');
    this.pushes.push([...operations]);
    const failing = operations.findIndex(({ id }) => id === this.failsAt);
    if (failing === 0) return fail('failed');
    const results = operations
      .slice(0, failing === -1 ? undefined : failing)
      .map((operation) => this.apply(operation as RecordedOperation, session.person.id));
    if (this.losesNextAnswer) {
      this.losesNextAnswer = false;
      return fail('unreachable');
    }
    return { ok: true, value: { results } };
  }

  async pull(token: string): Promise<Answers['pull']> {
    this.pullCount += 1;
    const problem = this.problem ?? this.pullProblem;
    if (problem) return fail(problem);
    if (!this.sessions.has(token)) return fail('unauthenticated');
    const { farm, duringPull } = this;
    this.duringPull = null;
    await duringPull?.();
    return { ok: true, value: farm };
  }

  /** As in the server, an operation runs once: sent again, it gets its first result. */
  private apply(operation: RecordedOperation, registeredBy: string): Result {
    const result = this.results.get(operation.id) ?? this.runOnce(operation, registeredBy);
    this.results.set(operation.id, result);
    return result;
  }

  private runOnce(operation: RecordedOperation, registeredBy: string): Result {
    if (operation.type !== 'voidRecord') return this.record(operation, registeredBy);
    const { recordId } = operation.data;
    if (this.undone.has(recordId)) {
      return { operationId: operation.id, status: 'applied', warnings: [] };
    }
    const result = this.record(operation, registeredBy);
    if (result.status === 'applied') this.undone.add(recordId);
    return result;
  }

  private record(operation: RecordedOperation, registeredBy: string): Result {
    const { id: operationId, registeredAt } = operation;
    const today = localDateOf(new Date(registeredAt));
    const outcome = recordAll(this.farm, [operation], { today, registeredBy, registeredAt });
    if (!outcome.ok) return { operationId, status: 'rejected', code: outcome.error };
    this.farm = outcome.value;
    const warnings = this.farm.animals
      .filter(({ id, earTag }) => (tagsIn(operation).get(id) ?? earTag) !== earTag)
      .map(({ id: animalId }) => ({ code: 'EAR_TAG_TAKEN' as const, animalId }));
    return { operationId, status: 'applied', warnings };
  }
}

/** The ear tag that an operation gives to each animal. */
function tagsIn({ type, data }: RecordedOperation): Map<string, string | null> {
  if (type === 'registerCalving') {
    return new Map(data.calves.map(({ animalId, earTag }) => [animalId, earTag]));
  }
  if (type === 'registerAnimal') return new Map([[data.animalId, data.earTag]]);
  if (type === 'updateAnimal') return new Map([[data.animalId, data.changes.earTag ?? null]]);
  return new Map();
}
