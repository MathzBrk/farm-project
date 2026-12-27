import { execFile } from 'node:child_process';
import { join } from 'node:path';
import { promisify } from 'node:util';

import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { Database } from '../src/platform/database';
import { truncateAll } from './helpers/db';
import { createMemoryLogger } from './helpers/memory-logger';
import { insertMember } from './helpers/records';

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

  it('refuses to invite in production without APP_URL, exiting with an error code', async () => {
    const { farmId, userId } = await insertMember(database);
    const production = { ...env, NODE_ENV: 'production' };

    const result = exec(process.execPath, [CLI, 'invite', '--farm', farmId, '--person', userId], {
      env: production,
    });

    await expect(result).rejects.toMatchObject({
      code: 1,
      stdout: '',
      stderr: expect.stringContaining('Set APP_URL') as string,
    });
    const { rowCount } = await database.query('SELECT id FROM invitations');
    expect(rowCount).toBe(0);
  });

  it('creates a farm in production without APP_URL', async () => {
    const production = { ...env, NODE_ENV: 'production' };

    const { stdout } = await exec(process.execPath, [CLI, 'create-farm', '--name', 'Boa Vista'], {
      env: production,
    });

    expect(stdout).toMatch(/^Farm: /);
  });

  it('says why when the database does not answer', async () => {
    const offline = { ...env, DATABASE_URL: 'postgresql://u:p@localhost:1/app_test' };

    const result = exec(process.execPath, [CLI, 'create-farm', '--name', 'A'], { env: offline });

    await expect(result).rejects.toMatchObject({
      code: 1,
      stderr: expect.stringMatching(/ECONNREFUSED/) as string,
    });
  });

  it('says why for each address when the database has several', async () => {
    const twoAddresses = `
      import dns from 'node:dns';
      dns.lookup = (_host, _options, callback) =>
        callback(null, ['127.0.0.1', '127.0.0.2'].map((address) => ({ address, family: 4 })));`;
    const offline = {
      ...env,
      DATABASE_URL: 'postgresql://u:p@database.test:1/app_test',
      NODE_OPTIONS: `--import=data:text/javascript,${encodeURIComponent(twoAddresses)}`,
    };

    const result = exec(process.execPath, [CLI, 'create-farm', '--name', 'A'], { env: offline });

    await expect(result).rejects.toMatchObject({
      code: 1,
      stderr: 'connect ECONNREFUSED 127.0.0.1:1\nconnect ECONNREFUSED 127.0.0.2:1\n',
    });
  });
});
