import type { ErrorCode, FieldErrors, Problem } from '@family-herd/contracts/errors';

import { env } from './env';
import { type Logger, logger } from './logger';

/** Failures detected by the client itself, when the API sent no problem document. */
type ClientErrorCode = 'HTTP_ERROR' | 'UNEXPECTED_RESPONSE';

type ApiErrorInit = Pick<Problem, 'status' | 'detail' | 'fields'> & {
  code: ErrorCode | ClientErrorCode;
};

export class ApiError extends Error {
  readonly status: number;
  readonly code: ErrorCode | ClientErrorCode;
  readonly fields: FieldErrors;

  constructor(problem: ApiErrorInit) {
    super(problem.detail);
    this.name = 'ApiError';
    this.status = problem.status;
    this.code = problem.code;
    this.fields = problem.fields ?? {};
  }
}

function isProblem(body: unknown): body is Problem {
  return typeof body === 'object' && body !== null && 'code' in body && 'detail' in body;
}

async function readJson(response: Response): Promise<unknown> {
  const type = response.headers.get('content-type') ?? '';
  return /[/+]json\b/.test(type) ? response.json() : undefined;
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  signal?: AbortSignal;
}

/**
 * Calls the API and returns the parsed JSON body (undefined for 204).
 * Failures are logged and thrown: `ApiError` for HTTP errors, the original error otherwise.
 * Aborted requests are rethrown without logging.
 */
export function createHttpClient(baseUrl: string, log: Logger) {
  return async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
    const { method = 'GET', body, signal } = options;
    const headers: Record<string, string> = { accept: 'application/json' };
    const init: RequestInit = { method, headers };
    if (signal) init.signal = signal;
    if (body !== undefined) {
      headers['content-type'] = 'application/json';
      init.body = JSON.stringify(body);
    }

    let response: Response;
    try {
      response = await fetch(`${baseUrl}${path}`, init);
    } catch (error) {
      if (!signal?.aborted) {
        log.error('network error', {
          method,
          path,
          message: error instanceof Error ? error.message : String(error),
        });
      }
      throw error;
    }

    const payload = await readJson(response);
    if (response.ok && (payload !== undefined || response.status === 204)) return payload as T;

    // A 2xx without JSON (e.g. an HTML fallback page on a misrouted /api) is a failure too.
    const problem: ApiErrorInit = isProblem(payload)
      ? payload
      : {
          status: response.status,
          code: response.ok ? 'UNEXPECTED_RESPONSE' : 'HTTP_ERROR',
          detail: response.ok ? 'Expected a JSON response' : response.statusText,
        };
    log.error('api error', { method, path, status: response.status, code: problem.code });
    throw new ApiError(problem);
  };
}

export const http = createHttpClient(env.VITE_API_URL, logger);
