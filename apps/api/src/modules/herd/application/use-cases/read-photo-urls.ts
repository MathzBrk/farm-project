import type { DatabaseAccess } from '../../../../platform/database';
import type { PhotoStorage } from '../ports/photo-storage';

type Input = { farmId: string; photoIds: string[] };

/** Gives addresses to read the files, leaving out the photos that have none to show. */
export class ReadPhotoUrls {
  private readonly database: DatabaseAccess;
  private readonly storage: PhotoStorage;

  constructor(database: DatabaseAccess, storage: PhotoStorage) {
    this.database = database;
    this.storage = storage;
  }

  async execute({ farmId, photoIds }: Input): Promise<{ photoId: string; url: string }[]> {
    const { rows } = await this.database.query<{ photoId: string; key: string }>(
      `SELECT id AS "photoId", storage_key AS key
       FROM animal_photos
       WHERE farm_id = $1 AND id = ANY($2) AND uploaded_at IS NOT NULL AND voided_at IS NULL
       ORDER BY id`,
      [farmId, photoIds],
    );
    return Promise.all(
      rows.map(async ({ photoId, key }) => ({ photoId, url: await this.storage.downloadUrl(key) })),
    );
  }
}
