import { describe, expect, it } from 'vitest';

import { signInRequestSchema } from '../src/access/index';

describe('signInRequestSchema', () => {
  it.each(['ABCD-EFGH', 'abcd efgh', ' abcdefgh '])('reads the code typed as "%s"', (typed) => {
    const request = signInRequestSchema.parse({ code: typed });

    expect(request).toEqual({ code: 'ABCDEFGH' });
  });

  it('keeps the link as it is', () => {
    const request = signInRequestSchema.parse({ link: 'aB-c_d' });

    expect(request).toEqual({ link: 'aB-c_d' });
  });

  it.each([
    ['nothing', {}],
    ['both at once', { link: 'a', code: 'b' }],
    ['a blank link', { link: '' }],
    ['a huge code', { code: 'A'.repeat(201) }],
  ])('refuses %s', (_case, body) => {
    const result = signInRequestSchema.safeParse(body);

    expect(result.success).toBe(false);
  });
});
