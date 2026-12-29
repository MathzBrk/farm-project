import type { DatabaseAccess } from '../../../../platform/database';
import { type PhotoFileProblem, photoFileProblem } from '../photo-file-problem';
import type { PhotoStorage } from '../ports/photo-storage';
import { findPhotoFile } from '../queries/find-photo-file';

type Input = { farmId: string; photoId: string };

type Outcome =
  { ok: true; uploadedAt: string } | { ok: false; error: 'NOT_FOUND' | PhotoFileProblem };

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

    const problem = await photoFileProblem(this.storage, photo.key);
    if (problem) return { ok: false, error: problem };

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
