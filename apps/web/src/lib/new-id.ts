/** The first 48 bits of a UUIDv7 are the time in milliseconds. */
const TIME_DIGITS = 12;

/**
 * A random UUIDv7: ids made later sort later. `crypto.randomUUID` is not used because it makes
 * another version, and does not exist when a phone opens the app by the address of the computer,
 * without HTTPS.
 */
export function newId(): string {
  const time = Date.now().toString(16).padStart(TIME_DIGITS, '0');
  const bytes = crypto.getRandomValues(new Uint8Array(10));
  const random = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  const variant = '89ab'.charAt((bytes[9] ?? 0) % 4);
  return [
    time.slice(0, 8),
    time.slice(8),
    `7${random.slice(0, 3)}`,
    `${variant}${random.slice(3, 6)}`,
    random.slice(6, 18),
  ].join('-');
}
