/**
 * Error contract shared by the API and its clients. Every error response is an
 * RFC 9457 problem document (`application/problem+json`) carrying one of these codes.
 */
export const ErrorCode = {
  BAD_REQUEST: 'BAD_REQUEST',
  VALIDATION_FAILED: 'VALIDATION_FAILED',
  /** No session, or a link or code that does not work. */
  UNAUTHENTICATED: 'UNAUTHENTICATED',
  NOT_FOUND: 'NOT_FOUND',
  CONFLICT: 'CONFLICT',
  PAYLOAD_TOO_LARGE: 'PAYLOAD_TOO_LARGE',
  UNSUPPORTED_MEDIA_TYPE: 'UNSUPPORTED_MEDIA_TYPE',
  /** Too many wrong links or codes: wait before trying again. */
  TOO_MANY_REQUESTS: 'TOO_MANY_REQUESTS',
  INTERNAL: 'INTERNAL_SERVER_ERROR',
} as const;

export type ErrorCode = (typeof ErrorCode)[keyof typeof ErrorCode];

/** Per-field messages, keyed by the dotted path of the invalid input. */
export type FieldErrors = Record<string, string[]>;

export interface Problem {
  type: string;
  title: string | undefined;
  status: number;
  code: ErrorCode;
  detail: string;
  /** Present on VALIDATION_FAILED. */
  fields?: FieldErrors;
}
