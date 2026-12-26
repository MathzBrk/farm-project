import { randomUUID } from 'node:crypto';

import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { CorrectEventDate } from '../src/modules/herd/application/use-cases/correct-event-date';
import { Database } from '../src/platform/database';
import { truncateAll } from './helpers/db';
import {
  anOperation,
  contextOf,
  insertCalving,
  insertInsemination,
  insertPregnancy,
  insertPregnancyLoss,
  insertWeaning,
  rowOf,
  soldOn,
  voidedBy,
} from './helpers/herd';
import { holdOpen, waitUntilBlocked } from './helpers/locks';
import { createMemoryLogger } from './helpers/memory-logger';
import { insertAnimal, insertMember, insertRow, type Member } from './helpers/records';

describe('CorrectEventDate (integration)', () => {
  const database = new Database(
    process.env.DATABASE_URL ?? '',
    createMemoryLogger('silent').logger,
  );
  const useCase = new CorrectEventDate(database);
  let member: Member;
  let author: Member;
  let neighbor: Member;
  let cow: string;

  beforeEach(async () => {
    await truncateAll(database);
    author = await insertMember(database);
    member = { ...author, userId: randomUUID() };
    await insertRow(database, 'users', { id: member.userId, name: 'João' });
    await insertRow(database, 'memberships', { farm_id: member.farmId, user_id: member.userId });
    neighbor = await insertMember(database);
    cow = await insertAnimal(database, author);
  });
  afterAll(() => database.close());

  /** Inseminated on 2026-01-10, confirmed on 2026-03-10 and lost on 2026-05-10. */
  async function insertLostPregnancy(owner = author, animal = cow) {
    const insemination = await insertInsemination(database, owner, animal);
    const pregnancy = await insertPregnancy(database, owner, insemination);
    const pregnancyLoss = await insertPregnancyLoss(database, owner, pregnancy);
    return { insemination, pregnancy, pregnancyLoss };
  }

  /** A calving on 2026-10-20 with one calf. */
  async function insertBirth(calfRow: Record<string, unknown> = {}) {
    const calving = await insertCalving(database, author, cow);
    const calf = await insertAnimal(database, author, {
      mother_id: cow,
      calving_id: calving,
      born_on: '2026-10-20',
      ...calfRow,
    });
    return { calving, calf };
  }

  describe('changing', () => {
    it.each([
      ['insemination', 'inseminations', 'occurred_on', '2026-01-05'],
      ['pregnancy', 'pregnancies', 'confirmed_on', '2026-03-20'],
      ['pregnancyLoss', 'pregnancy_losses', 'occurred_on', '2026-05-20'],
    ] as const)(
      'changes the date of a %s and keeps its author',
      async (type, table, column, date) => {
        const { [type]: id } = await insertLostPregnancy();
        const before = await rowOf(database, table, id);
        const operation = anOperation('correctEventDate', { recordType: type, recordId: id, date });

        const result = await useCase.execute(operation, contextOf(member));

        expect(result).toEqual({ status: 'applied', warnings: [] });
        expect(await rowOf(database, table, id)).toEqual({ ...before, [column]: date });
      },
    );

    it('changes the date of a weaning', async () => {
      const id = await insertWeaning(database, author, cow);
      const before = await rowOf(database, 'weanings', id);
      const operation = anOperation('correctEventDate', {
        recordType: 'weaning',
        recordId: id,
        date: '2025-09-01',
      });

      const result = await useCase.execute(operation, contextOf(member));

      expect(result).toEqual({ status: 'applied', warnings: [] });
      expect(await rowOf(database, 'weanings', id)).toEqual({
        ...before,
        occurred_on: '2025-09-01',
      });
    });

    it('changes the birth of every calf with the date of the calving', async () => {
      const { calving, calf } = await insertBirth();
      const twin = await insertAnimal(database, author, {
        mother_id: cow,
        calving_id: calving,
        born_on: '2026-10-20',
      });
      const older = await insertAnimal(database, author, { mother_id: cow, born_on: '2024-01-01' });
      const before = await rowOf(database, 'calvings', calving);
      const operation = anOperation('correctEventDate', {
        recordType: 'calving',
        recordId: calving,
        date: '2026-10-18',
      });

      const result = await useCase.execute(operation, contextOf(member));

      expect(result).toEqual({ status: 'applied', warnings: [] });
      expect(await rowOf(database, 'calvings', calving)).toEqual({
        ...before,
        occurred_on: '2026-10-18',
      });
      expect(await rowOf(database, 'animals', calf)).toMatchObject({ born_on: '2026-10-18' });
      expect(await rowOf(database, 'animals', twin)).toMatchObject({ born_on: '2026-10-18' });
      expect(await rowOf(database, 'animals', older)).toMatchObject({ born_on: '2024-01-01' });
    });

    it('leaves a calf that was undone as it was', async () => {
      const { calving, calf } = await insertBirth(voidedBy(author));
      const before = await rowOf(database, 'animals', calf);
      const operation = anOperation('correctEventDate', {
        recordType: 'calving',
        recordId: calving,
        date: '2026-10-18',
      });

      const result = await useCase.execute(operation, contextOf(member));

      expect(result).toEqual({ status: 'applied', warnings: [] });
      expect(await rowOf(database, 'animals', calf)).toEqual(before);
    });
  });

  describe('refusing', () => {
    it.each([
      ['an insemination after its pregnancy', 'insemination', 'inseminations', '2026-03-11'],
      ['a pregnancy before its insemination', 'pregnancy', 'pregnancies', '2026-01-09'],
      ['a pregnancy after its loss', 'pregnancy', 'pregnancies', '2026-05-11'],
      ['a loss before its pregnancy', 'pregnancyLoss', 'pregnancy_losses', '2026-03-09'],
    ] as const)('refuses %s and changes nothing', async (_case, type, table, date) => {
      const { [type]: id } = await insertLostPregnancy();
      const before = await rowOf(database, table, id);
      const operation = anOperation('correctEventDate', { recordType: type, recordId: id, date });

      const result = await useCase.execute(operation, contextOf(member));

      expect(result).toEqual({ status: 'rejected', code: 'DATE_OUT_OF_ORDER' });
      expect(await rowOf(database, table, id)).toEqual(before);
    });

    it('refuses a calving after an event of its calf and changes nothing', async () => {
      const { calving, calf } = await insertBirth();
      await insertWeaning(database, author, calf, { occurred_on: '2026-10-25' });
      const operation = anOperation('correctEventDate', {
        recordType: 'calving',
        recordId: calving,
        date: '2026-10-26',
      });

      const result = await useCase.execute(operation, contextOf(member));

      expect(result).toEqual({ status: 'rejected', code: 'DATE_OUT_OF_ORDER' });
      expect(await rowOf(database, 'calvings', calving)).toMatchObject({
        occurred_on: '2026-10-20',
      });
      expect(await rowOf(database, 'animals', calf)).toMatchObject({ born_on: '2026-10-20' });
    });

    it('refuses a calving after its calf left the farm', async () => {
      const { calving } = await insertBirth(soldOn(author, '2026-10-25'));
      const operation = anOperation('correctEventDate', {
        recordType: 'calving',
        recordId: calving,
        date: '2026-10-26',
      });

      const result = await useCase.execute(operation, contextOf(member));

      expect(result).toEqual({ status: 'rejected', code: 'DATE_OUT_OF_ORDER' });
    });

    it('refuses a date in the future', async () => {
      const id = await insertInsemination(database, author, cow);
      const operation = anOperation('correctEventDate', {
        recordType: 'insemination',
        recordId: id,
        date: '2026-12-27',
      });

      const result = await useCase.execute(operation, contextOf(member));

      expect(result).toEqual({ status: 'rejected', code: 'DATE_IN_FUTURE' });
    });
  });

  describe('finding', () => {
    it.each(['insemination', 'pregnancy', 'pregnancyLoss', 'calving', 'weaning'] as const)(
      'does not find a %s that does not exist',
      async (recordType) => {
        const operation = anOperation('correctEventDate', {
          recordType,
          recordId: randomUUID(),
          date: '2026-01-05',
        });

        const result = await useCase.execute(operation, contextOf(member));

        expect(result).toEqual({ status: 'rejected', code: 'RECORD_NOT_FOUND' });
      },
    );

    it.each([
      ['insemination', 'inseminations'],
      ['pregnancy', 'pregnancies'],
      ['pregnancyLoss', 'pregnancy_losses'],
    ] as const)('does not find or change a %s of another farm', async (type, table) => {
      const strange = await insertAnimal(database, neighbor);
      const { [type]: id } = await insertLostPregnancy(neighbor, strange);
      const before = await rowOf(database, table, id);
      const operation = anOperation('correctEventDate', {
        recordType: type,
        recordId: id,
        date: '2026-03-10',
      });

      const result = await useCase.execute(operation, contextOf(member));

      expect(result).toEqual({ status: 'rejected', code: 'RECORD_NOT_FOUND' });
      expect(await rowOf(database, table, id)).toEqual(before);
    });

    it.each([
      ['calving', 'calvings', insertCalving],
      ['weaning', 'weanings', insertWeaning],
    ] as const)('does not find or change a %s of another farm', async (type, table, insert) => {
      const id = await insert(database, neighbor, await insertAnimal(database, neighbor));
      const before = await rowOf(database, table, id);
      const operation = anOperation('correctEventDate', {
        recordType: type,
        recordId: id,
        date: '2026-03-10',
      });

      const result = await useCase.execute(operation, contextOf(member));

      expect(result).toEqual({ status: 'rejected', code: 'RECORD_NOT_FOUND' });
      expect(await rowOf(database, table, id)).toEqual(before);
    });

    it.each([
      ['insemination', 'inseminations', insertInsemination],
      ['calving', 'calvings', insertCalving],
      ['weaning', 'weanings', insertWeaning],
    ] as const)('does not bring back a %s that was undone', async (type, table, insert) => {
      const id = await insert(database, author, cow, voidedBy(author));
      const before = await rowOf(database, table, id);
      const operation = anOperation('correctEventDate', {
        recordType: type,
        recordId: id,
        date: '2026-01-05',
      });

      const result = await useCase.execute(operation, contextOf(member));

      expect(result).toEqual({ status: 'rejected', code: 'RECORD_NOT_FOUND' });
      expect(await rowOf(database, table, id)).toEqual(before);
    });
  });

  it('waits for another operation on the calf and sees its result', async () => {
    const { calving, calf } = await insertBirth();
    const release = await holdOpen(
      database,
      `UPDATE animals SET left_on = '2026-10-25', exit_reason = 'died', exit_registered_by = $3,
         exit_registered_at = now() WHERE farm_id = $1 AND id = $2`,
      [member.farmId, calf, member.userId],
    );
    const operation = anOperation('correctEventDate', {
      recordType: 'calving',
      recordId: calving,
      date: '2026-10-26',
    });

    const pending = useCase.execute(operation, contextOf(member));
    await waitUntilBlocked(database, 1);
    await release();
    const result = await pending;

    expect(result).toEqual({ status: 'rejected', code: 'DATE_OUT_OF_ORDER' });
  });

  it('refuses a calving before its insemination', async () => {
    const insemination = await insertInsemination(database, author, cow);
    const id = await insertCalving(database, author, cow, { insemination_id: insemination });
    const operation = anOperation('correctEventDate', {
      recordType: 'calving',
      recordId: id,
      date: '2026-01-09',
    });

    const result = await useCase.execute(operation, contextOf(member));

    expect(result).toEqual({ status: 'rejected', code: 'DATE_OUT_OF_ORDER' });
  });

  it('refuses an insemination after its calving', async () => {
    const id = await insertInsemination(database, author, cow);
    await insertCalving(database, author, cow, { insemination_id: id });
    const operation = anOperation('correctEventDate', {
      recordType: 'insemination',
      recordId: id,
      date: '2026-10-21',
    });

    const result = await useCase.execute(operation, contextOf(member));

    expect(result).toEqual({ status: 'rejected', code: 'DATE_OUT_OF_ORDER' });
  });

  it('refuses a weaning before the birth', async () => {
    const calf = await insertAnimal(database, author, { born_on: '2025-01-10' });
    const id = await insertWeaning(database, author, calf);
    const operation = anOperation('correctEventDate', {
      recordType: 'weaning',
      recordId: id,
      date: '2025-01-09',
    });

    const result = await useCase.execute(operation, contextOf(member));

    expect(result).toEqual({ status: 'rejected', code: 'DATE_OUT_OF_ORDER' });
  });

  it('refuses a weaning after the calf left the farm', async () => {
    const calf = await insertAnimal(database, author, soldOn(author, '2026-06-01'));
    const id = await insertWeaning(database, author, calf);
    const operation = anOperation('correctEventDate', {
      recordType: 'weaning',
      recordId: id,
      date: '2026-06-02',
    });

    const result = await useCase.execute(operation, contextOf(member));

    expect(result).toEqual({ status: 'rejected', code: 'AFTER_EXIT' });
  });
});
