import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { promisify } from 'node:util';

import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { Database } from '../src/platform/database';
import { truncateAll } from './helpers/db';
import { createMemoryLogger } from './helpers/memory-logger';
import { insertMember } from './helpers/records';

const exec = promisify(execFile);
const CLI = join(import.meta.dirname, '..', 'dist', 'access-cli.js');

describe('access script (integration, built dist/access-cli.js)', () => {
  const database = new Database(
    process.env.DATABASE_URL ?? '',
    createMemoryLogger('silent').logger,
  );
  // debug logs the SQL: stdout must have only the answer, whatever the level.
  const env = {
    PATH: process.env.PATH,
    DATABASE_URL: process.env.DATABASE_URL,
    LOG_LEVEL: 'debug',
  };

  beforeEach(() => truncateAll(database));
  afterAll(() => database.close());

  it('creates a farm and prints its id', async () => {
    const { stdout } = await exec(process.execPath, [CLI, 'create-farm', '--name', 'Boa Vista'], {
      env,
    });

    const { rows } = await database.query<{ id: string }>('SELECT id FROM farms');
    expect(stdout).toBe(`Farm: ${String(rows[0]?.id)}\n`);
  });

  it('adds a person and prints their id', async () => {
    const { farmId } = await insertMember(database);

    const { stdout } = await exec(
      process.execPath,
      [CLI, 'add-person', '--farm', farmId, '--name', 'João'],
      { env },
    );

    const { rows } = await database.query<{ id: string }>('SELECT id FROM users WHERE name = $1', [
      'João',
    ]);
    expect(stdout).toBe(`Person: ${String(rows[0]?.id)}\n`);
  });

  it.each([
    ['no command', [], 'Usage:'],
    ['an unknown command', ['delete-farm'], 'Usage:'],
    ['a missing option', ['create-farm'], 'is missing'],
    ['an unknown option', ['create-farm', '--name', 'A', '--color', 'red'], '--color'],
    ['a blank name', ['create-farm', '--name', ' '], 'The name is blank'],
    ['a malformed id', ['add-person', '--farm', '12', '--name', 'João'], 'must be the id printed'],
    [
      'an unknown farm',
      ['add-person', '--farm', randomUUID(), '--name', 'João'],
      'There is no farm with this id',
    ],
  ])('refuses %s with a clear message and an error code', async (_case, args, message) => {
    const result = exec(process.execPath, [CLI, ...args], { env });

    await expect(result).rejects.toMatchObject({
      code: 1,
      stdout: '',
      stderr: expect.stringContaining(message) as string,
    });
    const { rowCount } = await database.query('SELECT id FROM farms UNION SELECT id FROM users');
    expect(rowCount).toBe(0);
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
