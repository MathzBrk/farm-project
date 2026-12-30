import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { RenameFarm } from '../src/modules/herd/application/use-cases/rename-farm';
import { Database } from '../src/platform/database';
import { truncateAll } from './helpers/db';
import { anOperation, contextOf, rowOf } from './helpers/herd';
import { createMemoryLogger } from './helpers/memory-logger';
import { insertMember, type Member } from './helpers/records';

describe('RenameFarm (integration)', () => {
  const database = new Database(
    process.env.DATABASE_URL ?? '',
    createMemoryLogger('silent').logger,
  );
  const useCase = new RenameFarm(database);
  let member: Member;
  let neighbor: Member;

  beforeEach(async () => {
    await truncateAll(database);
    member = await insertMember(database);
    neighbor = await insertMember(database);
  });
  afterAll(() => database.close());

  const nameOf = async ({ farmId }: Member) => (await rowOf(database, 'farms', farmId)).name;

  it('changes the name of the farm, and of no other', async () => {
    const operation = anOperation('renameFarm', { name: 'Sítio Novo' });

    const result = await useCase.execute(operation, contextOf(member));

    expect(result).toEqual({ status: 'applied', warnings: [] });
    expect(await nameOf(member)).toBe('Sítio Novo');
    expect(await nameOf(neighbor)).toBe('Fazenda');
  });

  it('keeps the last name to arrive, even if it was typed before', async () => {
    const newer = anOperation('renameFarm', { name: 'Newer' }, '2026-07-12T12:00:00.000Z');
    const older = anOperation('renameFarm', { name: 'Older' }, '2026-07-01T12:00:00.000Z');
    await useCase.execute(newer, contextOf(member));

    await useCase.execute(older, contextOf(member));

    expect(await nameOf(member)).toBe('Older');
  });

  it('does not bring a name back when it is sent again', async () => {
    const first = anOperation('renameFarm', { name: 'First' });
    await useCase.execute(first, contextOf(member));
    await useCase.execute(anOperation('renameFarm', { name: 'Second' }), contextOf(member));

    const result = await useCase.execute(first, contextOf(member));

    expect(result).toEqual({ status: 'applied', warnings: [] });
    expect(await nameOf(member)).toBe('Second');
  });
});
