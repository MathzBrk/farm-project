import { expect, it } from 'vitest';

import { fail, ok } from './result';

it('wraps a value', () => {
  expect(ok(3)).toEqual({ ok: true, value: 3 });
});

it('wraps an error', () => {
  expect(fail('NOT_FEMALE')).toEqual({ ok: false, error: 'NOT_FEMALE' });
});
