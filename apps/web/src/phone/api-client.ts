import {
  type SignInRequest,
  type SignInResponse,
  signInResponseSchema,
} from '@family-herd/contracts/access';
import {
  farmCoverUploadedResponseSchema,
  photoUploadedResponseSchema,
  photoUploadResponseSchema,
  photoUrlsResponseSchema,
} from '@family-herd/contracts/herd';
import {
  type PullResponse,
  pullResponseSchema,
  type PushResponse,
  pushResponseSchema,
  type SyncOperation,
} from '@family-herd/contracts/sync';
import type { z } from 'zod';

export type FailureReason =
  /** No internet, or no answer in time. */
  | 'unreachable'
  /** The session ended, or the link or code does not work. */
  | 'unauthenticated'
  | 'too-many-attempts'
  /** The server answered, but not what it should. */
  | 'failed';

/** Why a photo did not go. */
export type PhotoFailure =
  | FailureReason
  /** The server already has the file or, when confirming, does not have it. */
  | 'conflict'
  /** The server will never accept this file. */
  | 'refused';

type Answer<T, R = FailureReason> =
  { readonly ok: true; readonly value: T } | { readonly ok: false; readonly reason: R };

interface Question {
  readonly token?: string;
  readonly body?: unknown;
}

const TIME_LIMIT_MS = 30_000;
/** A photo on a weak signal is slow, and not stopped. */
const FILE_TIME_LIMIT_MS = 120_000;
/** What the forms make of every photo. */
const PHOTO_TYPE = 'image/jpeg';

/** The only place that talks to the server. It never throws: every failure has a reason. */
export class ApiClient {
  private readonly address: string;

  /** `address` is the origin of the API; empty, the one that serves the app. */
  constructor(address: string) {
    this.address = address;
  }

  signIn(request: SignInRequest): Promise<Answer<SignInResponse>> {
    return this.ask('/access/sign-in', signInResponseSchema, { body: request });
  }

  push(token: string, operations: readonly SyncOperation[]): Promise<Answer<PushResponse>> {
    return this.ask('/sync/push', pushResponseSchema, { token, body: { operations } });
  }

  pull(token: string): Promise<Answer<PullResponse>> {
    return this.ask('/sync/pull', pullResponseSchema, { token });
  }

  /** Where to send the file of a photo that the server already knows. */
  photoUploadAddress(token: string, photoId: string): Promise<Answer<string, PhotoFailure>> {
    return this.uploadAddress(token, `/herd/photos/${photoId}/upload`);
  }

  /** Tells the server to look at the file, which is already in the storage. */
  confirmPhoto(token: string, photoId: string): Promise<Answer<unknown, PhotoFailure>> {
    const path = `/herd/photos/${photoId}/uploaded`;
    return this.ask(path, photoUploadedResponseSchema, { token, body: {} }, photoReasonOf);
  }

  /** Where to send the file of a new photo of the farm. The server does not know it before. */
  farmCoverUploadAddress(token: string, photoId: string): Promise<Answer<string, PhotoFailure>> {
    return this.uploadAddress(token, `/herd/photos/farm-cover/${photoId}/upload`);
  }

  /** The server looks at the file, and it is the photo of the farm from then on. */
  confirmFarmCover(token: string, photoId: string): Promise<Answer<unknown, PhotoFailure>> {
    const path = `/herd/photos/farm-cover/${photoId}/uploaded`;
    return this.ask(path, farmCoverUploadedResponseSchema, { token, body: {} }, photoReasonOf);
  }

  /** Where to receive the files of these photos. One without a file is left out. */
  async photoAddresses(
    token: string,
    photoIds: readonly string[],
  ): Promise<Answer<{ readonly photoId: string; readonly url: string }[]>> {
    const question = { token, body: { photoIds } };
    const answer = await this.ask('/herd/photos/urls', photoUrlsResponseSchema, question);
    return answer.ok ? { ok: true, value: answer.value.photos } : answer;
  }

  /** Straight to the storage. It is another company: the session never goes with it. */
  async sendPhotoFile(address: string, file: Blob): Promise<Answer<Blob>> {
    const headers = { 'content-type': PHOTO_TYPE };
    return callStorage(address, { method: 'PUT', headers, body: file });
  }

  async receivePhotoFile(address: string): Promise<Answer<Blob>> {
    return callStorage(address, { method: 'GET' });
  }

  private async uploadAddress(token: string, path: string): Promise<Answer<string, PhotoFailure>> {
    const question = { token, body: { contentType: PHOTO_TYPE } };
    const answer = await this.ask(path, photoUploadResponseSchema, question, photoReasonOf);
    return answer.ok ? { ok: true, value: answer.value.url } : answer;
  }

  private ask<T>(path: string, schema: z.ZodType<T>, question: Question): Promise<Answer<T>>;
  private ask<T, R>(
    path: string,
    schema: z.ZodType<T>,
    question: Question,
    reasonOfStatus: (status: number) => R,
  ): Promise<Answer<T, R | FailureReason>>;
  private async ask<T>(
    path: string,
    schema: z.ZodType<T>,
    { token, body }: Question,
    reasonOfStatus: (status: number) => unknown = reasonOf,
  ): Promise<Answer<T, unknown>> {
    let response: Response;
    let text: string;
    try {
      response = await fetch(`${this.address}/api${path}`, {
        method: body === undefined ? 'GET' : 'POST',
        headers: {
          ...(token !== undefined && { authorization: `Bearer ${token}` }),
          ...(body !== undefined && { 'content-type': 'application/json' }),
        },
        ...(body !== undefined && { body: JSON.stringify(body) }),
        cache: 'no-store',
        signal: AbortSignal.timeout(TIME_LIMIT_MS),
      });
      text = await response.text();
    } catch {
      return { ok: false, reason: 'unreachable' };
    }
    if (!response.ok) return { ok: false, reason: reasonOfStatus(response.status) };
    const { data } = schema.safeParse(parseJson(text));
    return data === undefined ? { ok: false, reason: 'failed' } : { ok: true, value: data };
  }
}

function reasonOf(status: number): FailureReason {
  if (status === 401) return 'unauthenticated';
  if (status === 429) return 'too-many-attempts';
  return 'failed';
}

function photoReasonOf(status: number): PhotoFailure {
  if (status === 409) return 'conflict';
  if (status === 413 || status === 415) return 'refused';
  return reasonOf(status);
}

async function callStorage(address: string, request: RequestInit): Promise<Answer<Blob>> {
  try {
    const signal = AbortSignal.timeout(FILE_TIME_LIMIT_MS);
    const response = await fetch(address, { ...request, cache: 'no-store', signal });
    if (!response.ok) return { ok: false, reason: 'failed' };
    return { ok: true, value: await response.blob() };
  } catch {
    // An address that expired ends here too: its answer does not let the browser read it.
    return { ok: false, reason: 'unreachable' };
  }
}

/** Undefined when it is not JSON, as the page of a Wi-Fi that asks for a login. */
function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
