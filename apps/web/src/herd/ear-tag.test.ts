import { describe, expect, it } from 'vitest';

import { anAnimal } from '../../test/an-animal';
import { ownerOfTag } from './ear-tag';

const estrela = anAnimal({ id: 'estrela', earTag: '031' });
const sold = anAnimal({
  id: 'sold',
  earTag: '027',
  exit: {
    reason: 'died',
    leftOn: '2026-06-30',
    deathCause: null,
    registeredBy: 'junior',
    registeredAt: '2026-06-30T12:00:00.000Z',
  },
});

const cow = anAnimal({ id: 'cow', earTag: 'A5' });
const untagged = anAnimal({ id: 'untagged' });

describe('ownerOfTag', () => {
  it.each([
    [' 31 ', estrela],
    ['a5', cow],
  ])('finds "%s" whatever the zeros on the left, spaces and case', (tag, owner) => {
    const result = ownerOfTag([estrela, cow], tag);

    expect(result).toBe(owner);
  });

  it.each([
    ['free', '32'],
    ['blank', ' '],
    ['of an animal that left', '27'],
  ])('is nobody for a tag that is %s', (_, tag) => {
    const result = ownerOfTag([estrela, sold, untagged], tag);

    expect(result).toBeNull();
  });
});
