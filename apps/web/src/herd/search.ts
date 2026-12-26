import type { AnimalView } from './animal-view';
import { isSameTag } from './ear-tag';

/** Without accents and case, so "fumaca" finds Fumaça. */
const plainText = (text: string): string =>
  text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

const isTagSearch = (query: string) => /^\d+$/.test(query);

/** "31" finds "031" as well as "310". */
const matchesTag = (tag: string | null, query: string) =>
  tag !== null && (tag.startsWith(query) || isSameTag(tag, query));

/** The search inside the list of animals. */
export function matchesNameOrTag({ label, records }: AnimalView, text: string): boolean {
  const query = plainText(text.trim());
  if (isTagSearch(query)) return matchesTag(records.animal.earTag, query);
  return plainText(label).includes(query);
}
