export interface PhotoFile {
  size: number;
  contentType: string | undefined;
}

/** Keeps the photo files. The phone sends and reads them itself, through addresses that expire. */
export interface PhotoStorage {
  /** Accepts a `PUT` of this file only, with this content type only. */
  uploadUrl(key: string, contentType: string): Promise<string>;
  downloadUrl(key: string): Promise<string>;
  /** Undefined when there is no file. */
  findFile(key: string): Promise<PhotoFile | undefined>;
  deleteFile(key: string): Promise<void>;
}
