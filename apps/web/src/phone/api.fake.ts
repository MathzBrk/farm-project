import type { SignInResponse } from '@family-herd/contracts/access';
import type { PullResponse, PushResponse, SyncOperation } from '@family-herd/contracts/sync';

import { localDateOf } from '@/herd/dates';
import type { RecordedOperation } from '@/herd/operations';
import { recordAll } from '@/herd/recorder';

import type { FailureReason, PhotoFailure } from './api-client';
import type { SyncApi } from './exchange';
import type { PhotoApi } from './photo-exchange';

type Api = SyncApi & PhotoApi;
type Answers = { readonly [K in keyof Api]: Awaited<ReturnType<Api[K]>> };
type Result = PushResponse['results'][number];

const fail = <R extends PhotoFailure = FailureReason>(reason: R) =>
  ({ ok: false, reason }) as const;

const STORAGE = 'https://storage.test/';

/**
 * A server in memory with its photo storage, shared by the phones of a test. It records with the
 * rules of the herd.
 */
export class FakeApi implements SyncApi, PhotoApi {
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

  /** The files in the storage, by the id of the photo. */
  readonly files = new Map<string, Blob>();
  /** The photos whose file was sent to the storage, in order, also when it did not arrive. */
  readonly sentFiles: string[] = [];
  /** Why the storage fails from now on, or null. The server still works. */
  storageProblem: FailureReason | null = null;
  /** The photos whose file does not arrive in the storage. */
  readonly lostFiles = new Set<string>();
  /** Why the server does not confirm the file of a photo. */
  readonly confirmProblems = new Map<string, PhotoFailure>();
  /** The photos asked for in each request, and those whose file was received. */
  readonly askedPhotos: (readonly string[])[] = [];
  readonly receivedFiles: string[] = [];
  /** Runs before the next file arrives in the phone. */
  duringReceive: (() => Promise<unknown>) | null = null;
  /** Runs before the next file arrives in the storage, as on a slow connection. */
  duringFile: (() => Promise<unknown>) | null = null;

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

  photoUploadAddress(token: string, photoId: string): Promise<Answers['photoUploadAddress']> {
    const problem = this.photoProblem(token, photoId);
    if (problem) return Promise.resolve(fail(problem));
    if (this.photo(photoId)?.uploadedAt) return Promise.resolve(fail('conflict'));
    return Promise.resolve({ ok: true, value: STORAGE + photoId });
  }

  async sendPhotoFile(address: string, file: Blob): Promise<Answers['sendPhotoFile']> {
    const photoId = address.slice(STORAGE.length);
    this.sentFiles.push(photoId);
    const { duringFile } = this;
    this.duringFile = null;
    await duringFile?.();
    if (this.storageProblem) return fail(this.storageProblem);
    if (this.lostFiles.has(photoId)) return fail('unreachable');
    this.files.set(photoId, file);
    return { ok: true, value: new Blob() };
  }

  confirmPhoto(token: string, photoId: string): Promise<Answers['confirmPhoto']> {
    const problem = this.photoProblem(token, photoId) ?? this.confirmProblems.get(photoId);
    if (problem) return Promise.resolve(fail(problem));
    if (!this.files.has(photoId)) return Promise.resolve(fail('conflict'));
    const uploadedAt = '2026-12-14T15:00:00.000Z';
    this.farm = {
      ...this.farm,
      photos: this.farm.photos.map((photo) =>
        photo.id === photoId ? { ...photo, uploadedAt } : photo,
      ),
    };
    return Promise.resolve({ ok: true, value: { uploadedAt } });
  }

  farmCoverUploadAddress(
    token: string,
    photoId: string,
  ): Promise<Answers['farmCoverUploadAddress']> {
    const problem = this.sessionProblem(token);
    if (problem) return Promise.resolve(fail(problem));
    if (this.farm.farmCoverId === photoId) return Promise.resolve(fail('conflict'));
    return Promise.resolve({ ok: true, value: STORAGE + photoId });
  }

  confirmFarmCover(token: string, photoId: string): Promise<Answers['confirmFarmCover']> {
    const problem = this.sessionProblem(token) ?? this.confirmProblems.get(photoId);
    if (problem) return Promise.resolve(fail(problem));
    if (!this.files.has(photoId)) return Promise.resolve(fail('conflict'));
    this.farm = { ...this.farm, farmCoverId: photoId };
    return Promise.resolve({ ok: true, value: { farmCoverId: photoId } });
  }

  photoAddresses(token: string, photoIds: readonly string[]): Promise<Answers['photoAddresses']> {
    if (this.problem) return Promise.resolve(fail(this.problem));
    if (!this.sessions.has(token)) return Promise.resolve(fail('unauthenticated'));
    this.askedPhotos.push(photoIds);
    const value = photoIds
      .filter((id) => id === this.farm.farmCoverId || this.photo(id)?.uploadedAt)
      .map((photoId) => ({ photoId, url: STORAGE + photoId }));
    return Promise.resolve({ ok: true, value });
  }

  async receivePhotoFile(address: string): Promise<Answers['receivePhotoFile']> {
    const photoId = address.slice(STORAGE.length);
    this.receivedFiles.push(photoId);
    const { duringReceive } = this;
    this.duringReceive = null;
    await duringReceive?.();
    if (this.storageProblem) return fail(this.storageProblem);
    const file = this.files.get(photoId);
    return file ? { ok: true, value: file } : fail('failed');
  }

  /** What the server answers before it looks at the file. */
  private photoProblem(token: string, photoId: string): FailureReason | null {
    return this.sessionProblem(token) ?? (this.photo(photoId) ? null : 'failed');
  }

  private sessionProblem(token: string): FailureReason | null {
    return this.problem ?? (this.sessions.has(token) ? null : 'unauthenticated');
  }

  private photo(photoId: string) {
    return this.farm.photos.find(({ id }) => id === photoId);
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
