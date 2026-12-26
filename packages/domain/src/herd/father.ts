import type { Animal, Insemination } from './records';
import { descending } from './sorting';

/** `insemination` is the one that led to the calving the animal was born in, if known. */
export function fatherOf(animal: Animal, insemination: Insemination | null): string | null {
  return insemination?.fatherName ?? animal.fatherName;
}

/** Names already used, the latest first, each written as it was the last time. */
export function suggestFatherNames(
  inseminations: readonly Insemination[],
  animals: readonly Animal[],
): string[] {
  const latestFirst = [...inseminations, ...animals].toSorted(
    descending(({ registeredAt }) => registeredAt),
  );
  const names = new Map<string, string>();
  for (const { fatherName } of latestFirst) {
    if (fatherName === null) continue;
    const key = withoutAccents(fatherName);
    if (!names.has(key)) names.set(key, fatherName);
  }
  return [...names.values()];
}

const withoutAccents = (name: string) => name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
