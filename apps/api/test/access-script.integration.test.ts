import { createHash, randomUUID } from 'node:crypto';

import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { createAccessScript } from '../src/modules/access/access.module';
import { Database } from '../src/platform/database';
import { truncateAll } from './helpers/db';
import { createMemoryLogger } from './helpers/memory-logger';
import { insertMember } from './helpers/records';

describe('commands of the access script (integration)', () => {
  const { logger, lines } = createMemoryLogger('debug');
  const database = new Database(process.env.DATABASE_URL ?? '', logger);
  const script = createAccessScript({
    database,
    app: { url: 'https://app.test', production: true },
  });

  beforeEach(() => truncateAll(database));
  afterAll(() => database.close());

  it('sets up a farm, printing the id, the link and the code of each person', async () => {
    const printed = await script([
      'setup-farm',
      ...['--name', 'Boa Vista'],
      ...['--person', 'João'],
      ...['--person', 'Ana'],
    ]);

    const { rows } = await database.query<{ farm_id: string; id: string; name: string }>(
      'SELECT farm_id, users.id, name FROM memberships JOIN users ON users.id = user_id',
    );
    const idOf = (name: string) => String(rows.find((row) => row.name === name)?.id);
    const [farm, joao, ana, terms] = printed.split('\n\n');
    const secrets = String.raw`Link: https://app\.test/entrar#[\w-]{43}\nCode: \w{4}-\w{4}`;
    expect(farm).toBe(`Farm: ${String(rows[0]?.farm_id)}`);
    expect(joao).toMatch(new RegExp(`^João\nPerson: ${idOf('João')}\n${secrets}$`));
    expect(ana).toMatch(new RegExp(`^Ana\nPerson: ${idOf('Ana')}\n${secrets}$`));
    expect(terms).toBe('Each works once, for 7 days. They are not shown again.');
  });

  it('refuses to set up a farm in production with a link to localhost, saving nothing', async () => {
    const misconfigured = createAccessScript({
      database,
      app: { url: 'http://localhost:5173', production: true },
    });

    const result = misconfigured(['setup-farm', '--name', 'Boa Vista', '--person', 'João']);

    await expect(result).rejects.toThrow('Set APP_URL');
    const { rowCount } = await database.query('SELECT id FROM farms');
    expect(rowCount).toBe(0);
  });

  it('refuses to set up a farm that exists', async () => {
    await script(['create-farm', '--name', 'Boa Vista']);

    const result = script(['setup-farm', '--name', 'Boa Vista', '--person', 'João']);

    await expect(result).rejects.toThrow('There is already a farm with this name');
  });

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

  it.each(['http://localhost:5173', 'http://127.0.0.1:5173', 'http://[::1]:5173'])(
    'refuses to invite in production with a link to %s, and keeps the earlier invitation',
    async (url) => {
      const { farmId, userId } = await insertMember(database);
      const earlier = await script(['invite', '--farm', farmId, '--person', userId]);
      const code = /^Code: (.+)$/m.exec(earlier)?.[1]?.replace('-', '') ?? '';
      const misconfigured = createAccessScript({ database, app: { url, production: true } });

      const result = misconfigured(['invite', '--farm', farmId, '--person', userId]);

      await expect(result).rejects.toThrow('Set APP_URL');
      const { rows } = await database.query(
        `SELECT code_hash FROM invitations
          WHERE link_used_at IS NULL AND code_used_at IS NULL AND expires_at > now()`,
      );
      expect(rows).toEqual([{ code_hash: createHash('sha256').update(code).digest() }]);
    },
  );

  it('invites with a link to localhost outside production', async () => {
    const { farmId, userId } = await insertMember(database);
    const local = createAccessScript({
      database,
      app: { url: 'http://localhost:5173', production: false },
    });

    const printed = await local(['invite', '--farm', farmId, '--person', userId]);

    expect(printed).toContain('Link: http://localhost:5173/entrar#');
  });

  it('ends the access of a member', async () => {
    const { farmId, userId } = await insertMember(database);
    await script(['invite', '--farm', farmId, '--person', userId]);

    const printed = await script(['end-access', '--farm', farmId, '--person', userId]);

    expect(printed).toBe('Access ended. Their records stay.');
    const { rowCount } = await database.query('SELECT id FROM invitations');
    expect(rowCount).toBe(0);
  });

  it.each([
    ['no command', [], 'Usage:'],
    ['an unknown command', ['delete-farm'], 'Usage:'],
    ['a missing option', ['create-farm'], 'is missing'],
    ['an unknown option', ['create-farm', '--name', 'A', '--color', 'red'], '--color'],
    ['an option of another command', ['create-farm', '--name', 'A', '--farm', 'B'], '"farm"'],
    ['a farm set up without people', ['setup-farm', '--name', 'A'], 'is missing'],
    ['a blank person', ['setup-farm', '--name', 'A', '--person', ' '], 'The name is blank'],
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
    [
      'the end of access of a stranger',
      ['end-access', '--farm', randomUUID(), '--person', randomUUID()],
      'This person is not a member of this farm',
    ],
  ])('refuses %s with a clear message, saving nothing', async (_case, args, message) => {
    const result = script(args);

    await expect(result).rejects.toThrow(message);
    const { rowCount } = await database.query('SELECT id FROM farms UNION SELECT id FROM users');
    expect(rowCount).toBe(0);
  });
});
