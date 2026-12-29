import type { DatabaseAccess } from '../../../../platform/database';
import type { PhotoStorage } from '../ports/photo-storage';
import { findPhotoFile } from '../queries/find-photo-file';

type Input = { farmId: string; photoId: string; contentType: string };

type Outcome = { ok: true; url: string } | { ok: false; error: 'NOT_FOUND' | 'ALREADY_UPLOADED' };

/** Gives the phone an address to send the file of a registered photo. */
export class RequestPhotoUpload {
  private readonly database: DatabaseAccess;
  private readonly storage: PhotoStorage;

  constructor(database: DatabaseAccess, storage: PhotoStorage) {
    this.database = database;
    this.storage = storage;
  }

  async execute({ farmId, photoId, contentType }: Input): Promise<Outcome> {
    const photo = await findPhotoFile(this.database, farmId, photoId);
    if (!photo) return { ok: false, error: 'NOT_FOUND' };
    // A new file would escape the checks. An address given before still works until it expires.
    if (photo.uploadedAt) return { ok: false, error: 'ALREADY_UPLOADED' };
    return { ok: true, url: await this.storage.uploadUrl(photo.key, contentType) };
  }
}
