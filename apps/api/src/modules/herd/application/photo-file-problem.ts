import { MAX_PHOTO_BYTES, photoUploadRequestSchema } from '@family-herd/contracts/herd';

import type { PhotoFile, PhotoStorage } from './ports/photo-storage';

type Refusal = 'TOO_LARGE' | 'WRONG_TYPE';

export type PhotoFileProblem = 'NO_FILE' | Refusal;

/** Why the file that reached the storage cannot be used. One that never can be is deleted. */
export async function photoFileProblem(
  storage: PhotoStorage,
  key: string,
): Promise<PhotoFileProblem | undefined> {
  const file = await storage.findFile(key);
  // An empty file is an upload that failed: the phone sends it again.
  if (!file || file.size === 0) return 'NO_FILE';
  const refusal = refusalOf(file);
  if (refusal) await storage.deleteFile(key);
  return refusal;
}

/** The address cannot limit the size, so it is checked here, when the file is already there. */
function refusalOf({ size, contentType }: PhotoFile): Refusal | undefined {
  if (size > MAX_PHOTO_BYTES) return 'TOO_LARGE';
  if (!photoUploadRequestSchema.safeParse({ contentType }).success) return 'WRONG_TYPE';
  return undefined;
}
