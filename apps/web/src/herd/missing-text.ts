import type { PhotoView } from './animal-view';

/** Why a photo is not on this phone, in its place. */
export function missingText(missing: PhotoView['missing'], author: string): string {
  if (missing === 'not-sent') return `Ainda não chegou do celular de ${author}`;
  return missing === 'receiving' ? 'Chegando…' : 'Aparece quando tiver internet';
}
