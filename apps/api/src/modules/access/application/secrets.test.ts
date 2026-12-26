import { describe, expect, it } from 'vitest';

import { newCode, newToken } from './secrets';

describe('newCode', () => {
  it('has eight characters and none that look alike', () => {
    const codes = Array.from({ length: 1_000 }, () => newCode());

    expect(codes.filter((code) => !/^[A-HJKMNP-Z2-9]{8}$/.test(code))).toEqual([]);
  });
});

describe('newToken', () => {
  it('has 32 random bytes, in characters that need no escaping in an address', () => {
    const token = newToken();

    expect(token).toMatch(/^[\w-]{43}$/);
  });
});
