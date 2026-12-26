import { expect, it } from 'vitest';

import { ascending, descending } from './sorting';

it('sorts by the key and keeps the order of equal keys', () => {
  const items = ['b1', 'a1', 'c1', 'a2'];
  const letter = (item: string) => item.slice(0, 1);

  expect(items.toSorted(ascending(letter))).toEqual(['a1', 'a2', 'b1', 'c1']);
  expect(items.toSorted(descending(letter))).toEqual(['c1', 'b1', 'a1', 'a2']);
});
