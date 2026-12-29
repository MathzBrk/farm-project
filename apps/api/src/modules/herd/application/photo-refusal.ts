import { MAX_PHOTO_BYTES, photoUploadRequestSchema } from '@family-herd/contracts/herd';

import type { PhotoFile } from './ports/photo-storage';

export type PhotoRefusal = 'TOO_LARGE' | 'WRONG_TYPE';

/** The address cannot limit the size, so it is checked here, when the file is already there. */
export function refusalOf({ size, contentType }: PhotoFile): PhotoRefusal | undefined {
  if (size > MAX_PHOTO_BYTES) return 'TOO_LARGE';
  if (!photoUploadRequestSchema.safeParse({ contentType }).success) return 'WRONG_TYPE';
  return undefined;
}
