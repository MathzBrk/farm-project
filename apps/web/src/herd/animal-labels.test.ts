import type { BreedingState, Exit } from '@family-herd/domain/herd';
import { describe, expect, it } from 'vitest';

import { anAnimal } from '../../test/an-animal';
import {
  animalDescription,
  animalLabel,
  animalMention,
  stateLabel,
  tagLabel,
} from './animal-labels';

const mimosa = anAnimal({ id: 'mimosa', name: 'Mimosa' });
const nameless = anAnimal({ id: 'nameless' });
const OPEN: BreedingState = { type: 'open' };

describe('animalLabel', () => {
  it('is the name, or the tag when there is no name', () => {
    expect(animalLabel(anAnimal({ name: 'Estrela', earTag: '031' }), null)).toBe('Estrela');
    expect(animalLabel(anAnimal({ earTag: '031' }), mimosa)).toBe('nº 031');
  });

  it('is the mother or the sex when there is neither', () => {
    expect(animalLabel(anAnimal(), mimosa)).toBe('Filha da Mimosa');
    expect(animalLabel(anAnimal({ sex: 'M' }), anAnimal({ earTag: '012' }))).toBe(
      'Filho da nº 012',
    );
    expect(animalLabel(anAnimal(), nameless)).toBe('Fêmea sem nome');
    expect(animalLabel(anAnimal({ sex: 'M' }), null)).toBe('Macho sem nome');
  });
});

describe('animalMention', () => {
  it('fits in the middle of a sentence', () => {
    expect(animalMention(mimosa, null)).toBe('a Mimosa');
    expect(animalMention(anAnimal({ sex: 'M', earTag: '040' }), null)).toBe('o nº 040');
    expect(animalMention(anAnimal(), mimosa)).toBe('a filha da Mimosa');
  });
});

describe('animalDescription', () => {
  it('shows only what is known', () => {
    const today = '2026-12-14';
    const known = anAnimal({ breed: 'Gir', bornOn: '2014-02-15' });

    expect(animalDescription(known, today)).toBe('Fêmea · Gir · 12 anos');
    expect(animalDescription(anAnimal({ sex: 'M' }), today)).toBe('Macho');
  });
});

describe('tagLabel', () => {
  it('says when there is no tag', () => {
    expect(tagLabel(anAnimal({ earTag: '008' }))).toBe('nº 008');
    expect(tagLabel(anAnimal())).toBe('sem brinco');
  });
});

describe('stateLabel', () => {
  const registration = { registeredBy: 'junior', registeredAt: '2026-06-30T12:00:00.000Z' };
  const sold: Exit = {
    reason: 'sold',
    leftOn: '2026-06-30',
    salePriceInCents: null,
    buyer: null,
    ...registration,
  };
  const died: Exit = { reason: 'died', leftOn: '2026-06-30', deathCause: null, ...registration };

  it.each([
    ['Vazia', { animal: anAnimal(), isNursing: false, breeding: OPEN }],
    ['Mamando', { animal: anAnimal(), isNursing: true, breeding: OPEN }],
    ['Garrote', { animal: anAnimal({ sex: 'M' }), isNursing: false, breeding: OPEN }],
    ['Vendida', { animal: anAnimal({ exit: sold }), isNursing: false, breeding: OPEN }],
    ['Vendido', { animal: anAnimal({ sex: 'M', exit: sold }), isNursing: false, breeding: OPEN }],
    ['Morreu', { animal: anAnimal({ exit: died }), isNursing: false, breeding: OPEN }],
  ])('is %s', (label, facts) => {
    expect(stateLabel(facts)).toBe(label);
  });
});
