import { expect, it } from 'vitest';

import { textOrNull } from './text';

it.each([
  ['Mimosa', 'Mimosa'],
  ['  Mimosa da Serra ', 'Mimosa da Serra'],
  ['', null],
  ['   ', null],
  [null, null],
])('reads %j as %j', (typed, expected) => {
  expect(textOrNull(typed)).toBe(expected);
});
