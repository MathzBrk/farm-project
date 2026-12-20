import { STATUS_CODES } from 'node:http';

import { ErrorCode, type FieldErrors, type Problem } from '@family-herd/contracts/errors';
import type { ErrorRequestHandler, RequestHandler } from 'express';
// req.log is added by pino-http (type augmentation of IncomingMessage)
import type {} from 'pino-http';
import { z } from 'zod';

import type { Env } from './env';

/** An error that is safe to show to the client, sent as an RFC 9457 problem document. */
export class HttpError extends Error {
  readonly status: number;
  readonly code: ErrorCode;
  readonly fields: FieldErrors | undefined;

  constructor(status: number, code: ErrorCode, message: string, fields?: FieldErrors) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

export function notFound(entity: string, id: string): HttpError {
  return new HttpError(404, ErrorCode.NOT_FOUND, `${entity} ${id} not found`);
}

export function validationFailed(error: z.ZodError): HttpError {
  const fields: FieldErrors = {};
  for (const issue of error.issues) {
    const key = issue.path.join('.') || '_';
    (fields[key] ??= []).push(issue.message);
  }
  return new HttpError(400, ErrorCode.VALIDATION_FAILED, 'Invalid input', fields);
}

/** Parses untrusted request data (body, params, query), throwing a 400 with per-field messages. */
export function parse<T extends z.ZodType>(schema: T, value: unknown): z.output<T> {
  const result = schema.safeParse(value);
  if (!result.success) throw validationFailed(result.error);
  return result.data;
}

/**
 * Public codes for the client errors raised by Express and its body parser. Explicit on
 * purpose: deriving them from Node's STATUS_CODES phrases would change the API contract
 * whenever Node aligns a phrase with RFC 9110 (413 is "Content Too Large" there).
 */
const CLIENT_ERROR_CODES: Partial<Record<number, ErrorCode>> = {
  400: ErrorCode.BAD_REQUEST,
  413: ErrorCode.PAYLOAD_TOO_LARGE,
  415: ErrorCode.UNSUPPORTED_MEDIA_TYPE,
};

function codeForStatus(status: number): ErrorCode {
  return CLIENT_ERROR_CODES[status] ?? ErrorCode.BAD_REQUEST;
}

/** Errors from Express and its body parser (http-errors) carry a status and `expose`. */
function isExposedClientError(error: unknown): error is Error & { status: number } {
  if (!(error instanceof Error) || !('status' in error) || !('expose' in error)) return false;
  return typeof error.status === 'number' && error.status < 500 && error.expose === true;
}

function sendProblem(
  res: Parameters<RequestHandler>[1],
  status: number,
  { code, detail, fields }: { code: ErrorCode; detail: string; fields?: FieldErrors | undefined },
): void {
  const problem: Problem = {
    type: 'about:blank',
    title: STATUS_CODES[status],
    status,
    code,
    detail,
  };
  if (fields) problem.fields = fields;
  res.status(status).type('application/problem+json').json(problem);
}

/** Catch-all for unmatched routes. Mount after every router. */
export const notFoundHandler: RequestHandler = (req, res) => {
  sendProblem(res, 404, {
    code: ErrorCode.NOT_FOUND,
    detail: `Route ${req.method} ${req.path} not found`,
  });
};

/**
 * Turns thrown errors into problem documents. Unexpected errors are logged with the
 * request id and, in production, their details are hidden from the client.
 */
export function createErrorHandler(env: Pick<Env, 'NODE_ENV'>): ErrorRequestHandler {
  return (error: unknown, req, res, next) => {
    // Headers already sent (e.g. a failed stream): let Express close the connection.
    if (res.headersSent) {
      next(error);
      return;
    }

    if (error instanceof HttpError) {
      sendProblem(res, error.status, {
        code: error.code,
        detail: error.message,
        fields: error.fields,
      });
      return;
    }

    if (isExposedClientError(error)) {
      sendProblem(res, error.status, { code: codeForStatus(error.status), detail: error.message });
      return;
    }

    req.log.error({ err: error }, 'unhandled error');
    const detail =
      env.NODE_ENV !== 'production' && error instanceof Error
        ? error.message
        : 'Internal server error';
    sendProblem(res, 500, { code: ErrorCode.INTERNAL, detail });
  };
}
