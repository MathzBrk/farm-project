import { execFile } from 'node:child_process';
import { join } from 'node:path';
import { promisify } from 'node:util';

import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { Database } from '../src/platform/database';
import { truncateAll } from './helpers/db';
import { createMemoryLogger } from './helpers/memory-logger';

const exec = promisify(execFile);
const CLI = join(import.meta.dirname, '..', 'dist', 'access-cli.js');

// Each command is tested in access-script.integration.test.ts; here, the program around them.
describe('access script (integration, built dist/access-cli.js)', () => {
  const database = new Database(
    process.env.DATABASE_URL ?? '',
    createMemoryLogger('silent').logger,
  );
  const env = {
    PATH: process.env.PATH,
    DATABASE_URL: process.env.DATABASE_URL,
    LOG_LEVEL: 'debug',
  };

  beforeEach(() => truncateAll(database));
  afterAll(() => database.close());

  it('prints only the answer on stdout and the logs on stderr', async () => {
    const { stdout, stderr } = await exec(
      process.execPath,
      [CLI, 'create-farm', '--name', 'Boa Vista'],
      { env },
    );

    const { rows } = await database.query<{ id: string }>('SELECT id FROM farms');
    expect(stdout).toBe(`Farm: ${String(rows[0]?.id)}\n`);
    expect(stderr).toContain('INSERT INTO farms');
  });

  it('exits with an error code and the reason when a command is refused', async () => {
    const result = exec(process.execPath, [CLI, 'create-farm', '--name', ' '], { env });

    await expect(result).rejects.toMatchObject({
      code: 1,
      stdout: '',
      stderr: 'The name is blank\n',
    });
  });

  it('says why when the database does not answer', async () => {
    const offline = { ...env, DATABASE_URL: 'postgresql://u:p@localhost:1/app_test' };

    const result = exec(process.execPath, [CLI, 'create-farm', '--name', 'A'], { env: offline });

    await expect(result).rejects.toMatchObject({
      code: 1,
      stderr: expect.stringMatching(/ECONNREFUSED|AggregateError/) as string,
    });
  });
});
