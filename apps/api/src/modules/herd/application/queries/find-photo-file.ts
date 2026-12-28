import type { Database } from '../../../../platform/database';

export type PhotoFileRow = { key: string; uploadedAt: Date | null };

/** Where the file of a photo is kept. Undefined when the photo is not of this farm or was undone. */
export async function findPhotoFile(
  database: Pick<Database, 'query'>,
  farmId: string,
  photoId: string,
): Promise<PhotoFileRow | undefined> {
  const { rows } = await database.query<PhotoFileRow>(
    `SELECT storage_key AS key, uploaded_at AS "uploadedAt"
     FROM animal_photos
     WHERE farm_id = $1 AND id = $2 AND voided_at IS NULL`,
    [farmId, photoId],
  );
  return rows[0];
}
