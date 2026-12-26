import { createHash, randomBytes, randomInt } from 'node:crypto';

/** Without 0, O, 1, I and L, which look alike on a phone. */
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 8;

/** Too long to guess: used in the link and as the session of a phone. */
export function newToken(): string {
  return randomBytes(32).toString('base64url');
}

/** Short enough to type. It is safe only because it expires and wrong attempts are limited. */
export function newCode(): string {
  return Array.from({ length: CODE_LENGTH }, () =>
    CODE_ALPHABET.charAt(randomInt(CODE_ALPHABET.length)),
  ).join('');
}

/** What the database keeps in place of a link, a code or a session token. */
export function hashOf(secret: string): Buffer {
  return createHash('sha256').update(secret).digest();
}
