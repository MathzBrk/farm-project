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

describe('ownerOfTag', () => {
  it('ignores the zeros on the left, spaces and case', () => {
    const cow = anAnimal({ id: 'a5', earTag: 'A5' });

    expect(ownerOfTag([estrela, cow], ' 31 ')).toBe(estrela);
    expect(ownerOfTag([estrela, cow], 'a5')).toBe(cow);
  });

  it('is nobody for a free tag, a blank one, or one of an animal that left', () => {
    expect(ownerOfTag([estrela, sold], '32')).toBeNull();
    expect(ownerOfTag([estrela, anAnimal()], ' ')).toBeNull();
    expect(ownerOfTag([estrela, sold], '27')).toBeNull();
  });
});
