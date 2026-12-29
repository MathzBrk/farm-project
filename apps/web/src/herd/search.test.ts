import { describe, expect, it } from 'vitest';

import { sampleHerd } from '@/mock/sample-herd';

import { NO_PHOTOS } from '../../test/a-herd';
import { animalViews } from './animal-view';
import { highlightParts, searchAnimals } from './search';

const TODAY = '2026-12-14';
const animals = animalViews(sampleHerd(TODAY), NO_PHOTOS, TODAY);

const found = ({ matches }: ReturnType<typeof searchAnimals>) =>
  matches.map(({ animal, reason }) => [animal.label, reason]);

describe('searchAnimals', () => {
  it.each([
    ['31', [['Estrela', 'achou pelo brinco 031']]],
    ['nº 031', [['Estrela', 'achou pelo brinco 031']]],
    ['FUMACA', [['Fumaça', null]]],
    [
      'trel',
      [
        ['Estrela', null],
        ['Estrela', null],
      ],
    ],
    ['', []],
    ['zz', []],
    ['999', []],
  ])('finds by name or tag: "%s"', (text, expected) => {
    const result = searchAnimals(animals, text);

    expect(found(result)).toEqual(expected);
    expect(result.suggestion).toBeNull();
  });

  it('finds a tag by its first digit, whatever the zeros on the left', () => {
    const result = searchAnimals(animals, '3');

    expect(result.matches.map(({ animal }) => animal.records.animal.earTag).toSorted()).toEqual([
      '031',
      '033',
      '036',
    ]);
  });

  it('understands a typo in the last word of a name', () => {
    const [first] = animals;
    const flor = first && { ...first, label: 'Flor do Campo' };

    const result = searchAnimals(flor ? [flor] : [], 'canpo');

    expect(result.suggestion).toBe('Flor do Campo');
  });

  it('finds a tag with letters', () => {
    const [first, ...others] = animals;
    const tagged = first && {
      ...first,
      records: { ...first.records, animal: { ...first.records.animal, earTag: 'A5' } },
    };

    const result = searchAnimals(tagged ? [tagged, ...others] : [], 'a5');

    expect(found(result)).toEqual([['Estrela', 'achou pelo brinco A5']]);
  });

  it('finds by breed and says so, with the animals that left at the end', () => {
    const result = searchAnimals(animals, 'girolando');

    expect(found(result)[0]).toEqual(['Cigana', 'achou pela raça Girolando']);
    expect(found(result).at(-1)).toEqual(['Malhada', 'achou pela raça Girolando']);
  });

  it.each([
    ['estrla', 'Estrela'],
    ['mimoza', 'Mimosa'],
    ['jirolando', 'Girolando'],
  ])('understands the typo "%s"', (text, suggestion) => {
    const result = searchAnimals(animals, text);

    expect(result.suggestion).toBe(suggestion);
    expect(result.matches.length).toBeGreaterThan(0);
  });

  it('suggests nothing for a word that is not close to any', () => {
    const result = searchAnimals(animals, 'trator');

    expect(result).toEqual({ matches: [], suggestion: null });
  });
});

describe('highlightParts', () => {
  it('finds the words whatever the accents, and keeps the text as it was written', () => {
    const result = highlightParts('Dei remédio e Remédio forte', 'remedio forte');

    expect(result).toEqual([
      { text: 'Dei ', isMatch: false },
      { text: 'remédio', isMatch: true },
      { text: ' e ', isMatch: false },
      { text: 'Remédio', isMatch: true },
      { text: ' ', isMatch: false },
      { text: 'forte', isMatch: true },
    ]);
  });

  it('highlights nothing for a single letter', () => {
    const result = highlightParts('Mimosa', 'm');

    expect(result).toEqual([{ text: 'Mimosa', isMatch: false }]);
  });
});
