// End-to-end smoke test: built API (dist) + `vite preview` proxy + Postgres (app_test).
// Usage: `pnpm smoke` (requires `pnpm db:up`). Never touches the dev database.
import { type ChildProcess, execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseEnv } from 'node:util';

const ROOT = join(import.meta.dirname, '..');
const API_DIR = join(ROOT, 'apps', 'api');
const WEB_DIR = join(ROOT, 'apps', 'web');
const API_PORT = process.env.SMOKE_API_PORT ?? '4100';
const WEB_PORT = process.env.SMOKE_WEB_PORT ?? '4173';
const API_URL = `http://127.0.0.1:${API_PORT}`;
const WEB_URL = `http://127.0.0.1:${WEB_PORT}`;
// example:note:start — remove with the Note example (docs/BOOTSTRAP.md)
const UUID_V7 = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
// example:note:end

const out = (line: string) => process.stdout.write(`${line}\n`);

interface Managed {
  name: string;
  child: ChildProcess;
  logs: string[];
}

function start(name: string, args: string[], cwd: string, env: NodeJS.ProcessEnv): Managed {
  const child = spawn(process.execPath, args, { cwd, env });
  const logs: string[] = [];
  const collect = (chunk: Buffer) => logs.push(...chunk.toString().split('\n').filter(Boolean));
  child.stdout.on('data', collect);
  child.stderr.on('data', collect);
  return { name, child, logs };
}

async function stop(proc: Managed): Promise<number | null> {
  // A child killed by a signal has exitCode === null but signalCode set
  if (proc.child.exitCode !== null || proc.child.signalCode !== null) return proc.child.exitCode;
  const exited = once(proc.child, 'exit') as Promise<[number | null]>;
  proc.child.kill('SIGTERM');
  const killer = setTimeout(() => proc.child.kill('SIGKILL'), 5_000);
  const [code] = await exited;
  clearTimeout(killer);
  return code;
}

async function waitFor(url: string, timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(1_000) });
      if (response.ok) return;
    } catch {
      // not up yet
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`${url} did not respond within ${String(timeoutMs)}ms`);
}

// example:note:start — remove with the Note example (docs/BOOTSTRAP.md)
async function callApi(method: string, path: string, body?: unknown) {
  const response = await fetch(`${WEB_URL}/api${path}`, {
    method,
    headers: body === undefined ? {} : { 'content-type': 'application/json' },
    body: body === undefined ? null : JSON.stringify(body),
    signal: AbortSignal.timeout(5_000),
  });
  const text = await response.text();
  if (!response.ok)
    throw new Error(`${method} ${path} answered ${String(response.status)}: ${text}`);
  return {
    status: response.status,
    data: text ? (JSON.parse(text) as unknown) : null,
    requestId: response.headers.get('x-request-id'),
  };
}
// example:note:end

async function step(name: string, run: () => Promise<void>): Promise<void> {
  try {
    await run();
    out(`✓ ${name}`);
  } catch (error) {
    throw new Error(`${name}: ${error instanceof Error ? error.message : String(error)}`, {
      cause: error,
    });
  }
}

const testEnv = parseEnv(readFileSync(join(API_DIR, '.env.test'), 'utf8'));
// Same override as apps/api/test/setup/test-env.ts
if (process.env.TEST_DATABASE_URL) testEnv.DATABASE_URL = process.env.TEST_DATABASE_URL;
if (!testEnv.DATABASE_URL?.includes('/app_test')) {
  throw new Error('DATABASE_URL (apps/api/.env.test or TEST_DATABASE_URL) must target app_test');
}

const processes: Managed[] = [];
let failed = false;

try {
  await step('migrate app_test', () => {
    try {
      execFileSync('pnpm', ['exec', 'prisma', 'migrate', 'deploy'], {
        cwd: API_DIR,
        env: { ...process.env, DATABASE_URL: testEnv.DATABASE_URL },
        stdio: 'pipe',
      });
    } catch (error) {
      const stderr = (error as { stderr?: Buffer }).stderr?.toString().trim() ?? '';
      throw new Error(`prisma migrate deploy failed (is \`pnpm db:up\` running?)\n${stderr}`, {
        cause: error,
      });
    }
    return Promise.resolve();
  });

  const api = start('api', ['dist/main.js'], API_DIR, {
    ...process.env,
    ...testEnv,
    NODE_ENV: 'production',
    LOG_LEVEL: 'info', // .env.test is silent; logs are needed to diagnose failures
    HOST: '127.0.0.1',
    PORT: API_PORT,
  });
  const web = start(
    'web',
    [
      'node_modules/vite/bin/vite.js',
      'preview',
      '--host',
      '127.0.0.1',
      '--port',
      WEB_PORT,
      '--strictPort',
    ],
    WEB_DIR,
    { ...process.env, API_PROXY_TARGET: API_URL },
  );
  processes.push(api, web);

  await step('api and web start', async () => {
    await Promise.all([waitFor(`${API_URL}/healthz`, 15_000), waitFor(WEB_URL, 15_000)]);
  });

  await step('web serves index.html', async () => {
    const html = await (await fetch(WEB_URL)).text();
    if (!html.includes('<div id="root">')) throw new Error('root element missing');
  });

  await step('/healthz and /readyz', async () => {
    for (const path of ['/healthz', '/readyz']) {
      const response = await fetch(`${API_URL}${path}`, { signal: AbortSignal.timeout(5_000) });
      if (!response.ok) throw new Error(`${path} answered ${String(response.status)}`);
    }
  });

  // example:note:start — remove with the Note example (docs/BOOTSTRAP.md)
  let noteId = '';
  await step('POST /api/notes through the web proxy', async () => {
    const { status, data, requestId } = await callApi('POST', '/notes', {
      title: `smoke ${new Date().toISOString()}`,
    });
    noteId = (data as { id: string }).id;
    if (status !== 201) throw new Error(`expected 201, got ${String(status)}`);
    if (!UUID_V7.test(noteId)) throw new Error(`id is not a UUID v7: ${noteId}`);
    if (!requestId) throw new Error('missing x-request-id header');
  });

  await step('GET /api/notes returns the new note', async () => {
    const { data } = await callApi('GET', '/notes?limit=100');
    const ids = (data as { id: string }[]).map((note) => note.id);
    if (!ids.includes(noteId)) throw new Error('created note not listed');
  });

  await step('DELETE /api/notes/:id cleans up', async () => {
    const { status } = await callApi('DELETE', `/notes/${noteId}`);
    if (status !== 204) throw new Error(`expected 204, got ${String(status)}`);
  });
  // example:note:end

  await step('api shuts down gracefully', async () => {
    const code = await stop(api);
    if (code !== 0) throw new Error(`exit code ${String(code)}`);
  });
} catch (error) {
  failed = true;
  out(`✗ ${error instanceof Error ? error.message : String(error)}`);
  for (const proc of processes) {
    out(`\n--- last ${proc.name} logs ---`);
    out(proc.logs.slice(-50).join('\n') || '(no output)');
  }
} finally {
  await Promise.all(processes.map(stop));
}

out(failed ? '\nsmoke: FAILED' : '\nsmoke: OK');
process.exitCode = failed ? 1 : 0;
