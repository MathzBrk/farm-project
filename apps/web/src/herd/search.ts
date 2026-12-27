import { plainText } from '@family-herd/domain/herd';

import { byLabel } from './animal-labels';
import type { AnimalView } from './animal-view';
import { readTag } from './ear-tag';

/** A number is always a tag. Text can be one too, such as "A5". */
const isTagNumber = (query: string) => /^\d+$/.test(query);

/** "3" finds "031" as well as "310". So does "03", the way the number is on the tag. */
const matchesTag = (tag: string | null, query: string) =>
  tag !== null && (tag.toLowerCase().startsWith(query) || readTag(tag).startsWith(readTag(query)));

/** What was typed, without the "nº" that the rows show before a tag. */
const readQuery = (text: string) => plainText(text.trim()).replace(/^n[º°o.]*\s*(?=\d)/, '');

/** The search inside the list of animals. */
export function matchesNameOrTag({ label, records }: AnimalView, text: string): boolean {
  const query = readQuery(text);
  if (query === '' || matchesTag(records.animal.earTag, query)) return true;
  return !isTagNumber(query) && plainText(label).includes(query);
}

export interface AnimalMatch {
  readonly animal: AnimalView;
  /** Why it was found, when it was not the name: "achou pela raça Gir". */
  readonly reason: string | null;
}

interface AnimalSearch {
  readonly matches: readonly AnimalMatch[];
  /** The name or the breed that the person probably meant. */
  readonly suggestion: string | null;
}

type RankedMatch = AnimalMatch & { readonly rank: number };

/** "Procurar": by name, tag or breed. When nothing matches, by a name or a breed that is close. */
export function searchAnimals(animals: readonly AnimalView[], text: string): AnimalSearch {
  const query = readQuery(text);
  if (query === '') return { matches: [], suggestion: null };
  const exact = animals.flatMap((animal) => exactMatch(animal, query) ?? []);
  if (exact.length > 0 || isTagNumber(query) || query.length < 3) {
    return { matches: exact.toSorted(byRelevance), suggestion: null };
  }
  const byName = animals.flatMap((animal) => closeName(animal, query) ?? []).toSorted(byRelevance);
  if (byName[0]) return { matches: byName, suggestion: byName[0].animal.label };
  const byBreed = animals
    .flatMap((animal) => closeBreed(animal, query) ?? [])
    .toSorted(byRelevance);
  return { matches: byBreed, suggestion: byBreed[0]?.animal.records.animal.breed ?? null };
}

/** The herd first, then the best match, then by name. */
function byRelevance(one: RankedMatch, other: RankedMatch): number {
  const left = ({ animal }: RankedMatch) => Number(animal.records.animal.exit !== null);
  return left(one) - left(other) || one.rank - other.rank || byLabel(one.animal, other.animal);
}

function exactMatch(animal: AnimalView, query: string): RankedMatch | null {
  const { earTag, breed } = animal.records.animal;
  const byTag = matchesTag(earTag, query)
    ? { animal, reason: `achou pelo brinco ${earTag ?? ''}`, rank: 1 }
    : null;
  if (isTagNumber(query)) return byTag;
  const name = plainText(animal.label);
  if (name.startsWith(query) || name.includes(` ${query}`)) {
    return { animal, reason: null, rank: 0 };
  }
  if (name.includes(query)) return { animal, reason: null, rank: 1 };
  if (byTag) return byTag;
  if (breed === null || !plainText(breed).includes(query)) return null;
  return { animal, reason: breedReason(breed), rank: 2 };
}

const breedReason = (breed: string) => `achou pela raça ${breed}`;

/** How many letters can be wrong before it is another word. */
const typosAllowed = (query: string) => (query.length >= 6 ? 2 : 1);

function closeName(animal: AnimalView, query: string): RankedMatch | null {
  const name = plainText(animal.label);
  // Each word, and also the start of it, for who has not finished typing.
  const words = [name, ...name.split(' ')].filter((word) => word.length >= 3);
  const rank = Math.min(
    ...words.flatMap((word) => [typos(query, word), typos(query, word.slice(0, query.length))]),
  );
  return rank <= typosAllowed(query) ? { animal, reason: null, rank } : null;
}

function closeBreed(animal: AnimalView, query: string): RankedMatch | null {
  const { breed } = animal.records.animal;
  if (breed === null || typos(query, plainText(breed)) > typosAllowed(query)) return null;
  return { animal, reason: breedReason(breed), rank: 0 };
}

/** Letters to add, remove or change to turn one word into the other (Levenshtein distance). */
function typos(one: string, other: string): number {
  const letters = Array.from(other);
  let previous = [0, ...letters.map((_, index) => index + 1)];
  Array.from(one).forEach((letter, row) => {
    const current = [row + 1];
    letters.forEach((otherLetter, column) => {
      const changed = (previous[column] ?? 0) + (letter === otherLetter ? 0 : 1);
      current.push(Math.min(changed, (previous[column + 1] ?? 0) + 1, (current[column] ?? 0) + 1));
    });
    previous = current;
  });
  return previous.at(-1) ?? 0;
}

interface TextPart {
  readonly text: string;
  readonly isMatch: boolean;
}

/** The words of a search, without the punctuation that a dictating keyboard adds. */
export const searchedWords = (query: string): readonly string[] =>
  plainText(query).match(/[a-z0-9]+/g) ?? [];

/** Splits a text around the words that were searched, to highlight them. */
export function highlightParts(text: string, query: string): TextPart[] {
  // Letter by letter, so each position is the same in both texts.
  const plain = Array.from(text.normalize('NFC'), (letter) => {
    const bare = plainText(letter);
    return bare.length === letter.length ? bare : letter;
  }).join('');
  const words = searchedWords(query).filter(({ length }) => length > 1);
  if (words.length === 0) return [{ text, isMatch: false }];
  const longestFirst = words.toSorted((one, other) => other.length - one.length);
  // The group keeps the words in the result, always at the odd positions.
  const pieces = plain.split(new RegExp(`(${longestFirst.join('|')})`));
  let start = 0;
  return pieces.flatMap((piece, index) => {
    const end = start + piece.length;
    const part = { text: text.normalize('NFC').slice(start, end), isMatch: index % 2 === 1 };
    start = end;
    return piece === '' ? [] : [part];
  });
}
