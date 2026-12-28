import {
  type SignInRequest,
  type SignInResponse,
  signInResponseSchema,
} from '@family-herd/contracts/access';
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

type Answer<T> =
  { readonly ok: true; readonly value: T } | { readonly ok: false; readonly reason: FailureReason };

const TIME_LIMIT_MS = 30_000;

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

  private async ask<T>(
    path: string,
    schema: z.ZodType<T>,
    { token, body }: { readonly token?: string; readonly body?: unknown },
  ): Promise<Answer<T>> {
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
    if (!response.ok) return { ok: false, reason: reasonOf(response.status) };
    const { data } = schema.safeParse(parseJson(text));
    return data === undefined ? { ok: false, reason: 'failed' } : { ok: true, value: data };
  }
}

function reasonOf(status: number): FailureReason {
  if (status === 401) return 'unauthenticated';
  if (status === 429) return 'too-many-attempts';
  return 'failed';
}

/** Undefined when it is not JSON, as the page of a Wi-Fi that asks for a login. */
function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
