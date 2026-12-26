import type { Animal } from '@family-herd/domain/herd';

/** "31" and "031" are the same tag, and so are "A5" and "a5". */
const readTag = (tag: string) => {
  const text = tag.trim().toLowerCase();
  return /^\d+$/.test(text) ? String(Number(text)) : text;
};

export const isSameTag = (one: string, other: string): boolean => readTag(one) === readTag(other);

/** The animal on the farm that uses this tag. One that left no longer does. */
export function ownerOfTag(animals: readonly Animal[], tag: string): Animal | null {
  const wanted = readTag(tag);
  if (wanted === '') return null;
  return (
    animals.find(
      ({ earTag, exit }) => exit === null && earTag !== null && readTag(earTag) === wanted,
    ) ?? null
  );
}
