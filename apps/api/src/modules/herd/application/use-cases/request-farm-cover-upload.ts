import type { DatabaseAccess } from '../../../../platform/database';
import { farmCoverKey } from '../farm-cover-key';
import type { PhotoStorage } from '../ports/photo-storage';
import { findFarmCoverId } from '../queries/find-farm-cover-id';

type Input = { farmId: string; photoId: string; contentType: string };

type Outcome = { ok: true; url: string } | { ok: false; error: 'ALREADY_UPLOADED' };

/** Gives the phone an address to send a new cover of the farm. It has no record to look for. */
export class RequestFarmCoverUpload {
  private readonly database: DatabaseAccess;
  private readonly storage: PhotoStorage;

  constructor(database: DatabaseAccess, storage: PhotoStorage) {
    this.database = database;
    this.storage = storage;
  }

  async execute(cover: Input): Promise<Outcome> {
    // The phone lost the answer to its confirmation. A new file would escape the checks.
    if ((await findFarmCoverId(this.database, cover.farmId)) === cover.photoId) {
      return { ok: false, error: 'ALREADY_UPLOADED' };
    }
    return {
      ok: true,
      url: await this.storage.uploadUrl(farmCoverKey(cover), cover.contentType),
    };
  }
}
