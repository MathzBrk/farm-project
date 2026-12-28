import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  NotFound,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

import type { R2Settings } from '../../../platform/env';
import type { PhotoFile, PhotoStorage } from '../application/ports/photo-storage';

const UPLOAD_SECONDS = 10 * 60;
const DOWNLOAD_SECONDS = 60 * 60;

/** Cloudflare R2, through the S3 protocol. Signing an address does not contact R2. */
export class R2PhotoStorage implements PhotoStorage {
  private readonly client: S3Client;
  private readonly bucket: string;

  constructor({ endpoint, bucket, accessKeyId, secretAccessKey }: R2Settings) {
    this.bucket = bucket;
    this.client = new S3Client({
      region: 'auto',
      endpoint,
      forcePathStyle: true,
      credentials: { accessKeyId, secretAccessKey },
      // The default would sign the checksum of an empty file into the upload address.
      requestChecksumCalculation: 'WHEN_REQUIRED',
      // Two attempts of 4 seconds: one call to R2 waits about 10 seconds at most.
      maxAttempts: 2,
      requestHandler: {
        connectionTimeout: 2_000,
        requestTimeout: 4_000,
        // Without this, a slow request only writes a warning.
        throwOnRequestTimeout: true,
      },
    });
  }

  async uploadUrl(key: string, contentType: string): Promise<string> {
    const command = new PutObjectCommand({
      Bucket: this.bucket,
      Key: key,
      ContentType: contentType,
    });
    return getSignedUrl(this.client, command, {
      expiresIn: UPLOAD_SECONDS,
      // Not signed by default: the address would accept any type.
      signableHeaders: new Set(['content-type']),
    });
  }

  async downloadUrl(key: string): Promise<string> {
    const command = new GetObjectCommand({ Bucket: this.bucket, Key: key });
    return getSignedUrl(this.client, command, { expiresIn: DOWNLOAD_SECONDS });
  }

  async findFile(key: string): Promise<PhotoFile | undefined> {
    try {
      const file = await this.client.send(new HeadObjectCommand({ Bucket: this.bucket, Key: key }));
      return { size: file.ContentLength ?? 0, contentType: file.ContentType };
    } catch (error) {
      if (error instanceof NotFound) return undefined;
      throw error;
    }
  }

  async deleteFile(key: string): Promise<void> {
    await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
  }
}
