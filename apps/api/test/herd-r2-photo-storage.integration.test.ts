import { once } from 'node:events';
import { createServer, type IncomingMessage, type RequestListener, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

import { afterEach, describe, expect, it } from 'vitest';

import { R2PhotoStorage } from '../src/modules/herd/infrastructure/r2-photo-storage';
import { createMemoryLogger } from './helpers/memory-logger';

const KEY = 'farm/photo';
const SECRET = 'a-secret-key';

const settingsFor = (endpoint: string) => ({
  endpoint,
  bucket: 'photos',
  accessKeyId: 'an-access-key',
  secretAccessKey: SECRET,
});

describe('R2PhotoStorage addresses', () => {
  const storage = new R2PhotoStorage(settingsFor('https://account.r2.test'));

  it('signs an upload of one file for 10 minutes', async () => {
    const url = new URL(await storage.uploadUrl(KEY, 'image/jpeg'));

    expect(url.origin + url.pathname).toBe('https://account.r2.test/photos/farm/photo');
    expect(url.searchParams.get('X-Amz-Expires')).toBe('600');
  });

  it('signs the content type, so the storage refuses another one', async () => {
    const url = new URL(await storage.uploadUrl(KEY, 'image/jpeg'));

    expect(url.searchParams.get('X-Amz-SignedHeaders')).toBe('content-type;host');
  });

  it('leaves the checksum out of the upload, because the file is not known yet', async () => {
    const url = await storage.uploadUrl(KEY, 'image/jpeg');

    expect(url.toLowerCase()).not.toContain('checksum');
  });

  it('signs a download for 1 hour', async () => {
    const url = new URL(await storage.downloadUrl(KEY));

    expect(url.origin + url.pathname).toBe('https://account.r2.test/photos/farm/photo');
    expect(url.searchParams.get('X-Amz-Expires')).toBe('3600');
  });
});

describe('R2PhotoStorage files (integration, local HTTP server)', () => {
  let server: Server;
  let requests: IncomingMessage[];

  /** A storage that answers every request the same way. */
  async function aStorageThat(answers: RequestListener): Promise<R2PhotoStorage> {
    requests = [];
    server = createServer((req, res) => {
      requests.push(req);
      answers(req, res);
    }).listen(0, '127.0.0.1');
    await once(server, 'listening');
    const { port } = server.address() as AddressInfo;
    return new R2PhotoStorage(settingsFor(`http://127.0.0.1:${String(port)}`));
  }

  afterEach(async () => {
    server.closeAllConnections();
    server.close();
    await once(server, 'close');
  });

  it('tells the size and the type of a file', async () => {
    const storage = await aStorageThat((_req, res) => {
      res.writeHead(200, { 'content-length': '1234', 'content-type': 'image/jpeg' }).end();
    });

    const file = await storage.findFile(KEY);

    expect(file).toEqual({ size: 1234, contentType: 'image/jpeg' });
    expect(requests.map(({ method, url }) => `${method ?? ''} ${url ?? ''}`)).toEqual([
      'HEAD /photos/farm/photo',
    ]);
  });

  it('finds nothing when there is no file', async () => {
    const storage = await aStorageThat((_req, res) => {
      res.writeHead(404).end();
    });

    const file = await storage.findFile(KEY);

    expect(file).toBeUndefined();
  });

  it('fails, instead of finding nothing, when the key is refused', async () => {
    const storage = await aStorageThat((_req, res) => {
      res.writeHead(403).end();
    });

    const file = storage.findFile(KEY);

    await expect(file).rejects.toMatchObject({ $metadata: { httpStatusCode: 403 } });
  });

  it('has no key and no signature in the log of a failure', async () => {
    const storage = await aStorageThat((_req, res) => {
      res.writeHead(403).end();
    });
    const failure: unknown = await storage.findFile(KEY).catch((error: unknown) => error);
    const { logger, lines } = createMemoryLogger('error');

    logger.error({ err: failure }, 'unhandled error');

    expect(lines).toHaveLength(1);
    expect(JSON.stringify(lines)).not.toMatch(/a-secret-key|an-access-key|signature/i);
  });

  it('gives up within about 10 seconds when the storage does not answer', async () => {
    const storage = await aStorageThat(() => undefined);
    const started = Date.now();

    const file = storage.findFile(KEY);

    await expect(file).rejects.toMatchObject({ name: 'TimeoutError' });
    expect(Date.now() - started).toBeLessThan(10_000);
    expect(requests).toHaveLength(2);
  }, 15_000);

  it('deletes a file', async () => {
    const storage = await aStorageThat((_req, res) => {
      res.writeHead(204).end();
    });

    await storage.deleteFile(KEY);

    expect(requests.map(({ method, url }) => `${method ?? ''} ${url ?? ''}`)).toEqual([
      expect.stringMatching(/^DELETE \/photos\/farm\/photo/),
    ]);
  });
});
