import type { PhotoFile, PhotoStorage } from './photo-storage';

/** Keeps in memory the size and the type of each file. */
export class FakePhotoStorage implements PhotoStorage {
  readonly files = new Map<string, PhotoFile>();

  uploadUrl(key: string, contentType: string): Promise<string> {
    return Promise.resolve(`https://storage.test/put/${key}?type=${contentType}`);
  }

  downloadUrl(key: string): Promise<string> {
    return Promise.resolve(`https://storage.test/get/${key}`);
  }

  findFile(key: string): Promise<PhotoFile | undefined> {
    return Promise.resolve(this.files.get(key));
  }

  deleteFile(key: string): Promise<void> {
    this.files.delete(key);
    return Promise.resolve();
  }
}
