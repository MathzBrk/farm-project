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
      execFileSync('pnpm', ['run', 'db:migrate'], {
        cwd: API_DIR,
        env: { ...process.env, DATABASE_URL: testEnv.DATABASE_URL },
        stdio: 'pipe',
      });
    } catch (error) {
      const stderr = (error as { stderr?: Buffer }).stderr?.toString().trim() ?? '';
      throw new Error(`db:migrate failed (is \`pnpm db:up\` running?)\n${stderr}`, {
        cause: error,
      });
    }
    return Promise.resolve();
  });

  const api = start('api', ['dist/main.js'], API_DIR, {
    ...process.env,
    ...testEnv,
    NODE_ENV: 'production',
    // Made up: production needs them to start, and no step asks for a photo.
    R2_ENDPOINT: 'http://127.0.0.1:1',
    R2_BUCKET: 'photos',
    R2_ACCESS_KEY_ID: 'key',
    R2_SECRET_ACCESS_KEY: 'secret',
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

  await step('/api asks for a session with a problem document through the web proxy', async () => {
    const response = await fetch(`${WEB_URL}/api/sync/pull`, {
      signal: AbortSignal.timeout(5_000),
    });
    const type = response.headers.get('content-type') ?? '';
    if (response.status !== 401) throw new Error(`expected 401, got ${String(response.status)}`);
    if (!type.startsWith('application/problem+json')) throw new Error(`content-type ${type}`);
    if (!response.headers.get('x-request-id')) throw new Error('missing x-request-id header');
  });

  await step('a person added by the script signs in and pulls the farm', async () => {
    // The answer is `Farm: <id>`, `Person: <id>` or `Link: <link>` and `Code: <code>`.
    const access = (label: string, ...args: string[]) => {
      const printed = execFileSync(process.execPath, ['dist/access-cli.js', ...args], {
        cwd: API_DIR,
        env: { ...process.env, ...testEnv },
        encoding: 'utf8',
      });
      const value = new RegExp(`^${label}: (.+)$`, 'm').exec(printed)?.[1];
      if (!value) throw new Error(`the script did not print ${label}`);
      return value;
    };
    const farm = access('Farm', 'create-farm', '--name', 'Smoke');
    const person = access('Person', 'add-person', '--farm', farm, '--name', 'Smoke');
    const code = access('Code', 'invite', '--farm', farm, '--person', person);

    const signedIn = await fetch(`${WEB_URL}/api/access/sign-in`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ code }),
      signal: AbortSignal.timeout(5_000),
    });
    if (!signedIn.ok) throw new Error(`sign-in answered ${String(signedIn.status)}`);
    const { token } = (await signedIn.json()) as { token: string };

    const pulled = await fetch(`${WEB_URL}/api/sync/pull`, {
      headers: { authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(5_000),
    });
    if (!pulled.ok) throw new Error(`pull answered ${String(pulled.status)}`);
    const { members } = (await pulled.json()) as { members: { id: string }[] };
    if (members[0]?.id !== person) throw new Error('the person is not in the farm');
  });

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
