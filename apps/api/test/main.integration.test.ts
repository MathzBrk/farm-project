import { type ChildProcess, spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer, type Server } from 'node:net';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

const MAIN = join(import.meta.dirname, '..', 'dist', 'main.js');

async function freePort(): Promise<number> {
  const server = createServer().listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  server.close();
  if (address === null || typeof address === 'string') throw new Error('no port');
  return address.port;
}

function startApi(env: Record<string, string | undefined>) {
  const child = spawn(process.execPath, [MAIN], {
    // production = plain JSON logs (development would pretty-print)
    env: {
      PATH: process.env.PATH,
      NODE_ENV: 'production',
      HOST: '127.0.0.1',
      LOG_LEVEL: 'info',
      // Made up: production needs them to start, and no test here asks for a photo.
      R2_ENDPOINT: 'http://127.0.0.1:1',
      R2_BUCKET: 'photos',
      R2_ACCESS_KEY_ID: 'key',
      R2_SECRET_ACCESS_KEY: 'secret',
      ...env,
    },
  });
  let output = '';
  child.stdout.on('data', (chunk: Buffer) => (output += chunk.toString()));
  child.stderr.on('data', (chunk: Buffer) => (output += chunk.toString()));
  const exited = once(child, 'exit') as Promise<[number | null, NodeJS.Signals | null]>;
  return { child, exited, output: () => output };
}

async function waitForHealthz(port: number, child: ChildProcess): Promise<void> {
  const deadline = Date.now() + 10_000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error('api exited before becoming healthy');
    try {
      const response = await fetch(`http://127.0.0.1:${String(port)}/healthz`);
      if (response.ok) return;
    } catch {
      // not listening yet
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error('api did not become healthy in time');
}

describe('main bootstrap (integration, built dist/main.js)', () => {
  it('serves /healthz and exits 0 on SIGTERM', async () => {
    const port = await freePort();
    const api = startApi({ DATABASE_URL: process.env.DATABASE_URL, PORT: String(port) });

    await waitForHealthz(port, api.child);
    api.child.kill('SIGTERM');
    const [code] = await api.exited;

    expect(code).toBe(0);
    expect(api.output()).toContain('shutting down');
  });

  it('shuts down promptly after serving database-backed requests', async () => {
    const port = await freePort();
    const api = startApi({ DATABASE_URL: process.env.DATABASE_URL, PORT: String(port) });

    await waitForHealthz(port, api.child);
    const ready = await fetch(`http://127.0.0.1:${String(port)}/readyz`);
    expect(ready.status).toBe(200);
    const started = Date.now();
    api.child.kill('SIGTERM');
    const [code] = await api.exited;

    expect(code).toBe(0);
    expect(Date.now() - started).toBeLessThan(3_000);
  });

  it('exits non-zero naming the variable when the environment is invalid', async () => {
    const api = startApi({ PORT: String(await freePort()) });

    const [code] = await api.exited;

    expect(code).not.toBe(0);
    expect(api.output()).toContain('DATABASE_URL');
  });

  it('refuses to start in production without the photo storage', async () => {
    const api = startApi({
      DATABASE_URL: process.env.DATABASE_URL,
      PORT: String(await freePort()),
      R2_ENDPOINT: '',
      R2_BUCKET: '',
      R2_ACCESS_KEY_ID: '',
      R2_SECRET_ACCESS_KEY: '',
    });

    const [code] = await api.exited;

    expect(code).toBe(1);
    expect(api.output()).toContain('R2_ENDPOINT, R2_BUCKET');
  });

  it('logs a fatal error and exits non-zero when the port is taken', async () => {
    const blocker: Server = createServer().listen(0, '127.0.0.1');
    await once(blocker, 'listening');
    const address = blocker.address();
    if (address === null || typeof address === 'string') throw new Error('no port');

    try {
      const api = startApi({ DATABASE_URL: process.env.DATABASE_URL, PORT: String(address.port) });
      const [code] = await api.exited;

      expect(code).toBe(1);
      expect(api.output()).toContain('"level":60');
      expect(api.output()).toContain('EADDRINUSE');
    } finally {
      blocker.close();
    }
  });
});
