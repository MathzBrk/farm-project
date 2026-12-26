import type { BreedingState, Exit } from '@family-herd/domain/herd';
import { describe, expect, it } from 'vitest';

import { anAnimal } from '../../test/an-animal';
import {
  animalDescription,
  animalLabel,
  animalMention,
  breedAndTag,
  stateLabel,
  tagLabel,
} from './animal-labels';

const mimosa = anAnimal({ id: 'mimosa', name: 'Mimosa' });
const tagged = anAnimal({ id: 'tagged', earTag: '012' });
const nameless = anAnimal({ id: 'nameless' });

describe('animalLabel', () => {
  it.each([
    ['the name', anAnimal({ name: 'Estrela', earTag: '031' }), null, 'Estrela'],
    ['the tag without a name', anAnimal({ earTag: '031' }), mimosa, 'nº 031'],
    ['the mother without both', anAnimal(), mimosa, 'Filha da Mimosa'],
    ['the tag of the mother', anAnimal({ sex: 'M' }), tagged, 'Filho da nº 012'],
    ['the sex when the mother has nothing either', anAnimal(), nameless, 'Fêmea sem nome'],
    ['the sex without a mother', anAnimal({ sex: 'M' }), null, 'Macho sem nome'],
  ])('is %s', (_, animal, mother, label) => {
    const result = animalLabel(animal, mother);

    expect(result).toBe(label);
  });
});

describe('animalMention', () => {
  it.each([
    [mimosa, null, 'a Mimosa'],
    [anAnimal({ sex: 'M', earTag: '040' }), null, 'o nº 040'],
    [anAnimal(), mimosa, 'a filha da Mimosa'],
  ])('fits in the middle of a sentence', (animal, mother, mention) => {
    const result = animalMention(animal, mother);

    expect(result).toBe(mention);
  });
});

describe('animalDescription', () => {
  it.each([
    [anAnimal({ breed: 'Gir', bornOn: '2014-02-15' }), 'Fêmea · Gir · 12 anos'],
    [anAnimal({ sex: 'M' }), 'Macho'],
  ])('shows only what is known', (animal, description) => {
    const result = animalDescription(animal, '2026-12-14');

    expect(result).toBe(description);
  });
});

describe('breedAndTag', () => {
  it.each([
    [anAnimal({ earTag: '031', breed: 'Gir' }), 'nº 031 · Gir'],
    [anAnimal(), 'sem brinco'],
  ])('leaves out a breed that is not known', (animal, label) => {
    const result = breedAndTag(animal);

    expect(result).toBe(label);
  });
});

describe('tagLabel', () => {
  it.each([
    [anAnimal({ earTag: '008' }), 'nº 008'],
    [anAnimal(), 'sem brinco'],
  ])('is the tag, or says there is none', (animal, label) => {
    const result = tagLabel(animal);

    expect(result).toBe(label);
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
  const breeding: BreedingState = { type: 'open' };

  it.each([
    ['Vazia', { animal: anAnimal(), isNursing: false, breeding }],
    ['Mamando', { animal: anAnimal(), isNursing: true, breeding }],
    ['Garrote', { animal: anAnimal({ sex: 'M' }), isNursing: false, breeding }],
    ['Vendida', { animal: anAnimal({ exit: sold }), isNursing: false, breeding }],
    ['Vendido', { animal: anAnimal({ sex: 'M', exit: sold }), isNursing: false, breeding }],
    ['Morreu', { animal: anAnimal({ exit: died }), isNursing: false, breeding }],
  ])('is %s', (label, facts) => {
    const result = stateLabel(facts);

    expect(result).toBe(label);
  });
});
