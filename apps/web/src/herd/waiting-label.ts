import type { Waiting } from './herd-context';
import { noteCount } from './notes';

/** "2 anotações e 1 foto", or only what there is of the two. */
export function waitingLabel({ count, photoCount }: Waiting): string {
  if (photoCount === 0) return noteCount(count);
  return count === 0 ? photosLabel(photoCount) : `${noteCount(count)} e ${photosLabel(photoCount)}`;
}

const photosLabel = (count: number): string => (count === 1 ? '1 foto' : `${String(count)} fotos`);
