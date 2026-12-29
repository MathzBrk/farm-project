import { type ChildProcess, spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { Invite } from '../src/modules/access/application/use-cases/invite';
import { Database } from '../src/platform/database';
import { truncateAll } from './helpers/db';
import { aNewAnimal, anOperation, insertPhoto } from './helpers/herd';
import { createMemoryLogger } from './helpers/memory-logger';
import { insertAnimal, insertMember, type Member } from './helpers/records';

const API = join(import.meta.dirname, '..');
const WRANGLER = join(API, 'node_modules', 'wrangler', 'bin', 'wrangler.js');

async function listen(server: Server): Promise<number> {
  await once(server.listen(0, '127.0.0.1'), 'listening');
  return (server.address() as AddressInfo).port;
}

async function freePort(): Promise<number> {
  const server = createServer();
  const port = await listen(server);
  server.close();
  return port;
}

/** The Worker of `wrangler.jsonc` in the local runtime of Cloudflare. Nothing leaves the computer. */
function startWorker(port: number, storageUrl: string, stateDir: string) {
  const variables = {
    LOG_LEVEL: 'warn',
    R2_ENDPOINT: storageUrl,
    R2_BUCKET: 'photos',
    R2_ACCESS_KEY_ID: 'key',
    R2_SECRET_ACCESS_KEY: 'secret',
  };
  const flags = Object.entries(variables).flatMap(([key, value]) => ['--var', `${key}:${value}`]);
  const args = ['dev', '--ip', '127.0.0.1', '--port', String(port), '--inspector-port', '0'];
  const state = ['--persist-to', stateDir];
  const child = spawn(process.execPath, [WRANGLER, ...args, ...state, ...flags], {
    cwd: API,
    env: {
      ...process.env,
      CI: 'true',
      WRANGLER_SEND_METRICS: 'false',
      CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE: process.env.DATABASE_URL,
    },
  });
  let output = '';
  child.stdout.on('data', (chunk: Buffer) => (output += chunk.toString()));
  child.stderr.on('data', (chunk: Buffer) => (output += chunk.toString()));
  return { child, output: () => output };
}

async function waitForHealthz(url: string, worker: ReturnType<typeof startWorker>): Promise<void> {
  const deadline = Date.now() + 40_000;
  while (Date.now() < deadline && worker.child.exitCode === null) {
    const response = await fetch(`${url}/healthz`).catch(() => undefined);
    if (response?.ok) return;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`the Worker did not start:\n${worker.output()}`);
}

describe('the API on Cloudflare Workers (integration, wrangler dev)', () => {
  const database = new Database(
    process.env.DATABASE_URL ?? '',
    createMemoryLogger('silent').logger,
  );
  // In the place of R2: every file asked about is a small JPEG.
  const storage = createServer((_request, response) => {
    response.writeHead(200, { 'content-type': 'image/jpeg', 'content-length': 1000 }).end();
  });
  // Wrangler keeps the count of attempts between runs: each run needs its own.
  const stateDir = mkdtempSync(join(tmpdir(), 'worker-test-'));
  let worker: ChildProcess;
  let url: string;
  let member: Member;
  let headers: Record<string, string>;

  beforeAll(async () => {
    const storageUrl = `http://127.0.0.1:${String(await listen(storage))}`;
    const port = await freePort();
    url = `http://127.0.0.1:${String(port)}`;
    const started = startWorker(port, storageUrl, stateDir);
    worker = started.child;
    await waitForHealthz(url, started);
  }, 45_000);

  afterAll(async () => {
    const exited = once(worker, 'exit');
    if (worker.exitCode === null && worker.kill()) await exited;
    rmSync(stateDir, { recursive: true, force: true });
    storage.close();
    await database.close();
  });

  const post = (path: string, body: unknown) =>
    fetch(`${url}/api${path}`, { method: 'POST', headers, body: JSON.stringify(body) });

  beforeEach(async () => {
    await truncateAll(database);
    member = await insertMember(database);
    headers = { 'content-type': 'application/json' };
    const invited = await new Invite(database, 'https://app.test').execute(member);
    if (!invited.ok) throw new Error(invited.error);
    const signedIn = await post('/access/sign-in', { code: invited.code });
    const { token } = (await signedIn.json()) as { token: string };
    headers.authorization = `Bearer ${token}`;
  });

  it('answers requests at the same time and one after the other, each with its connection', async () => {
    const pull = () => fetch(`${url}/api/sync/pull`, { headers });

    const together = await Promise.all([pull(), pull(), pull(), pull(), pull()]);
    const after = [await pull(), await pull()];

    expect([...together, ...after].map(({ status }) => status)).toEqual(Array(7).fill(200));
  });

  it('records an operation once, even when copies of it arrive together', async () => {
    const operation = anOperation('registerAnimal', aNewAnimal({ name: 'Mimosa' }));
    const body = { operations: [operation] };

    const responses = await Promise.all([
      post('/sync/push', body),
      post('/sync/push', body),
      post('/sync/push', body),
    ]);

    const applied = { results: [{ operationId: operation.id, status: 'applied', warnings: [] }] };
    const answers = await Promise.all(responses.map((response) => response.json()));
    expect(answers).toEqual([applied, applied, applied]);
    const { rows } = await database.query('SELECT name FROM animals');
    expect(rows).toEqual([{ name: 'Mimosa' }]);
  });

  it('signs the address of a photo', async () => {
    const photoId = await insertPhoto(database, member, await insertAnimal(database, member));

    const response = await post(`/herd/photos/${photoId}/upload`, { contentType: 'image/jpeg' });

    expect(response.status).toBe(200);
    expect(await response.text()).toContain('X-Amz-Signature=');
  });

  it('asks the storage about the file of a photo', async () => {
    const photoId = await insertPhoto(database, member, await insertAnimal(database, member));

    const response = await post(`/herd/photos/${photoId}/uploaded`, {});

    expect(response.status).toBe(200);
    const { rows } = await database.query('SELECT uploaded_at FROM animal_photos');
    expect(rows).toEqual([{ uploaded_at: expect.any(Date) as Date }]);
  });

  // The last one: it uses up the attempts of this address.
  it('refuses too many sign-in attempts from one address', async () => {
    // The count starts again every minute, so 21 attempts pass ten in one of two periods.
    const attempts = Array.from({ length: 21 }, () => post('/access/sign-in', { code: 'WRONG' }));

    const responses = await Promise.all(attempts);

    expect(new Set(responses.map(({ status }) => status))).toEqual(new Set([401, 429]));
  });
});
