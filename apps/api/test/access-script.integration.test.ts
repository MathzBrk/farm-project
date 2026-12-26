import { randomUUID } from 'node:crypto';

import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { createAccessScript } from '../src/modules/access/access.module';
import { Database } from '../src/platform/database';
import { truncateAll } from './helpers/db';
import { createMemoryLogger } from './helpers/memory-logger';
import { insertMember } from './helpers/records';

describe('commands of the access script (integration)', () => {
  const { logger, lines } = createMemoryLogger('debug');
  const database = new Database(process.env.DATABASE_URL ?? '', logger);
  const script = createAccessScript({ database, appUrl: 'https://app.test' });

  beforeEach(() => truncateAll(database));
  afterAll(() => database.close());

  it('creates a farm and prints its id', async () => {
    const printed = await script(['create-farm', '--name', 'Boa Vista']);

    const { rows } = await database.query<{ id: string }>('SELECT id FROM farms');
    expect(printed).toBe(`Farm: ${String(rows[0]?.id)}`);
  });

  it('adds a person and prints their id', async () => {
    const { farmId } = await insertMember(database);

    const printed = await script(['add-person', '--farm', farmId, '--name', 'João']);

    const { rows } = await database.query<{ id: string }>('SELECT id FROM users WHERE name = $1', [
      'João',
    ]);
    expect(printed).toBe(`Person: ${String(rows[0]?.id)}`);
  });

  it('prints the link and the code of an invitation, and logs neither', async () => {
    const { farmId, userId } = await insertMember(database);

    const printed = await script(['invite', '--farm', farmId, '--person', userId]);

    const [link = '', code = ''] = printed.split('\n');
    expect(link).toMatch(/^Link: https:\/\/app\.test\/entrar#[\w-]{43}$/);
    expect(code).toMatch(/^Code: \w{4}-\w{4}$/);
    const logged = JSON.stringify(lines);
    expect(logged).toContain('INSERT INTO invitations');
    expect(logged).not.toContain(link.split('#')[1]);
    expect(logged).not.toContain(code.replace('Code: ', ''));
    expect(logged).not.toContain(code.replace('Code: ', '').replace('-', ''));
  });

  it.each([
    ['no command', [], 'Usage:'],
    ['an unknown command', ['delete-farm'], 'Usage:'],
    ['a missing option', ['create-farm'], 'is missing'],
    ['an unknown option', ['create-farm', '--name', 'A', '--color', 'red'], '--color'],
    ['an option of another command', ['create-farm', '--name', 'A', '--farm', 'B'], '"farm"'],
    ['a blank name', ['create-farm', '--name', ' '], 'The name is blank'],
    ['a malformed id', ['add-person', '--farm', '12', '--name', 'João'], 'must be the id printed'],
    [
      'an unknown farm',
      ['add-person', '--farm', randomUUID(), '--name', 'João'],
      'There is no farm with this id',
    ],
    [
      'an invitation for a stranger',
      ['invite', '--farm', randomUUID(), '--person', randomUUID()],
      'This person is not a member of this farm',
    ],
  ])('refuses %s with a clear message, saving nothing', async (_case, args, message) => {
    const result = script(args);

    await expect(result).rejects.toThrow(message);
    const { rowCount } = await database.query('SELECT id FROM farms UNION SELECT id FROM users');
    expect(rowCount).toBe(0);
  });
});
