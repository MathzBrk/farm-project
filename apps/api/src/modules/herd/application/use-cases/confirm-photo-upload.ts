import { MAX_PHOTO_BYTES, photoUploadRequestSchema } from '@family-herd/contracts/herd';

import type { DatabaseAccess } from '../../../../platform/database';
import type { PhotoFile, PhotoStorage } from '../ports/photo-storage';
import { findPhotoFile } from '../queries/find-photo-file';

type Input = { farmId: string; photoId: string };

type Refusal = 'TOO_LARGE' | 'WRONG_TYPE';

type Outcome =
  { ok: true; uploadedAt: string } | { ok: false; error: 'NOT_FOUND' | 'NO_FILE' | Refusal };

/** Marks a photo as uploaded, after looking at the file that reached the storage. */
export class ConfirmPhotoUpload {
  private readonly database: DatabaseAccess;
  private readonly storage: PhotoStorage;

  constructor(database: DatabaseAccess, storage: PhotoStorage) {
    this.database = database;
    this.storage = storage;
  }

  // No transaction: a slow storage would keep the row locked.
  async execute({ farmId, photoId }: Input): Promise<Outcome> {
    const photo = await findPhotoFile(this.database, farmId, photoId);
    if (!photo) return { ok: false, error: 'NOT_FOUND' };
    if (photo.uploadedAt) return { ok: true, uploadedAt: photo.uploadedAt.toISOString() };

    const file = await this.storage.findFile(photo.key);
    // An empty file is an upload that failed: the phone sends it again.
    if (!file || file.size === 0) return { ok: false, error: 'NO_FILE' };
    const refusal = refusalOf(file);
    if (refusal) {
      await this.storage.deleteFile(photo.key);
      return { ok: false, error: refusal };
    }

    // Of two confirmations at once, both answer the first instant.
    const { rows } = await this.database.query<{ uploadedAt: Date }>(
      `UPDATE animal_photos SET uploaded_at = COALESCE(uploaded_at, now())
       WHERE farm_id = $1 AND id = $2 AND voided_at IS NULL
       RETURNING uploaded_at AS "uploadedAt"`,
      [farmId, photoId],
    );
    if (!rows[0]) return { ok: false, error: 'NOT_FOUND' };
    return { ok: true, uploadedAt: rows[0].uploadedAt.toISOString() };
  }
}

/** The address cannot limit the size, so it is checked here, when the file is already there. */
function refusalOf({ size, contentType }: PhotoFile): Refusal | undefined {
  if (size > MAX_PHOTO_BYTES) return 'TOO_LARGE';
  if (!photoUploadRequestSchema.safeParse({ contentType }).success) return 'WRONG_TYPE';
  return undefined;
}
