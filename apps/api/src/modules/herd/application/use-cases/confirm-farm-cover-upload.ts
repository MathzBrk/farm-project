import type { DatabaseAccess } from '../../../../platform/database';
import { farmCoverKey } from '../farm-cover-key';
import { type PhotoRefusal, refusalOf } from '../photo-refusal';
import type { PhotoStorage } from '../ports/photo-storage';
import { findFarmCoverId } from '../queries/find-farm-cover-id';

type Input = { farmId: string; photoId: string };

type Outcome = { ok: true; farmCoverId: string } | { ok: false; error: 'NO_FILE' | PhotoRefusal };

/** Changes the cover of the farm, after looking at the file that reached the storage. */
export class ConfirmFarmCoverUpload {
  private readonly database: DatabaseAccess;
  private readonly storage: PhotoStorage;

  constructor(database: DatabaseAccess, storage: PhotoStorage) {
    this.database = database;
    this.storage = storage;
  }

  // No transaction: a slow storage would keep the row locked. The last confirmation wins.
  async execute(photo: Input): Promise<Outcome> {
    const confirmed: Outcome = { ok: true, farmCoverId: photo.photoId };
    if ((await findFarmCoverId(this.database, photo.farmId)) === photo.photoId) return confirmed;

    const key = farmCoverKey(photo);
    const file = await this.storage.findFile(key);
    // An empty file is an upload that failed: the phone sends it again.
    if (!file || file.size === 0) return { ok: false, error: 'NO_FILE' };
    const refusal = refusalOf(file);
    if (refusal) {
      await this.storage.deleteFile(key);
      return { ok: false, error: refusal };
    }

    await this.database.query('UPDATE farms SET cover_photo_key = $2 WHERE id = $1', [
      photo.farmId,
      key,
    ]);
    return confirmed;
  }
}
