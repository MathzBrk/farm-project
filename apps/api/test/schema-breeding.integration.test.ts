import { randomUUID } from 'node:crypto';

import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { Database } from '../src/platform/database';
import { truncateAll } from './helpers/db';
import { createMemoryLogger } from './helpers/memory-logger';
import { insertAnimal, insertMember, insertRecord, type Member, refusal } from './helpers/records';

type Row = Record<string, unknown>;

describe('schema: breeding cycle (integration)', () => {
  const database = new Database(
    process.env.DATABASE_URL ?? '',
    createMemoryLogger('silent').logger,
  );
  let member: Member;
  let cow: string;

  beforeEach(async () => {
    await truncateAll(database);
    member = await insertMember(database);
    cow = await insertAnimal(database, member, { name: 'Mimosa' });
  });
  afterAll(() => database.close());

  const record = (table: string, row: Row) => insertRecord(database, table, member, row);
  const inseminate = (animalId = cow, row: Row = {}) =>
    record('inseminations', { animal_id: animalId, occurred_on: '2025-10-01', ...row });
  const confirm = (inseminationId: string, animalId = cow) =>
    record('pregnancies', {
      animal_id: animalId,
      insemination_id: inseminationId,
      confirmed_on: '2025-12-01',
    });
  const calve = (row: Row = {}) =>
    record('calvings', { animal_id: cow, occurred_on: '2026-07-12', ...row });
  const lose = (pregnancyId: string, row: Row = {}) =>
    record('pregnancy_losses', {
      animal_id: cow,
      pregnancy_id: pregnancyId,
      occurred_on: '2026-02-01',
      ...row,
    });
  const wean = (calfId: string, row: Row = {}) =>
    record('weanings', { calf_id: calfId, occurred_on: '2027-02-01', ...row });
  const voided = () => ({ voided_at: new Date(), voided_by: member.userId });

  describe('links between events', () => {
    it('refuses an insemination of an animal from another farm', async () => {
      const other = await insertMember(database);
      const strange = await insertAnimal(database, other);

      expect(await refusal(inseminate(strange))).toBe('inseminations_animal_id_fkey');
    });

    it('refuses a calving of a cow from another farm', async () => {
      const other = await insertMember(database);
      const strange = await insertAnimal(database, other);

      expect(await refusal(calve({ animal_id: strange }))).toBe('calvings_animal_id_fkey');
    });

    it('refuses a weaning of a calf from another farm', async () => {
      const other = await insertMember(database);
      const strange = await insertAnimal(database, other);

      expect(await refusal(wean(strange))).toBe('weanings_calf_id_fkey');
    });

    it('refuses an event registered by someone who is not a member of the farm', async () => {
      const other = await insertMember(database);

      expect(await refusal(inseminate(cow, { registered_by: other.userId }))).toBe(
        'inseminations_registered_by_fkey',
      );
    });

    it('refuses an event voided by someone who is not a member of the farm', async () => {
      const other = await insertMember(database);

      expect(
        await refusal(inseminate(cow, { voided_at: new Date(), voided_by: other.userId })),
      ).toBe('inseminations_voided_by_fkey');
    });

    it("refuses a pregnancy that points to another cow's insemination", async () => {
      const otherCow = await insertAnimal(database, member);
      const insemination = await inseminate(otherCow);

      expect(await refusal(confirm(insemination))).toBe('pregnancies_insemination_id_fkey');
    });

    it("refuses a pregnancy loss that points to another cow's pregnancy", async () => {
      const otherCow = await insertAnimal(database, member);
      const pregnancy = await confirm(await inseminate(otherCow), otherCow);

      expect(await refusal(lose(pregnancy))).toBe('pregnancy_losses_pregnancy_id_fkey');
    });

    it("refuses a calving that points to another cow's insemination", async () => {
      const otherCow = await insertAnimal(database, member);
      const insemination = await inseminate(otherCow);

      expect(await refusal(calve({ insemination_id: insemination }))).toBe(
        'calvings_insemination_id_fkey',
      );
    });

    it('refuses a pregnancy without an insemination', async () => {
      expect(
        await refusal(record('pregnancies', { animal_id: cow, confirmed_on: '2025-12-01' })),
      ).toBe('23502');
    });

    it('accepts a calving without an insemination, as in the old notebook', async () => {
      await expect(calve()).resolves.toBeTypeOf('string');
    });
  });

  describe('calves', () => {
    it('refuses a calf whose mother is not the cow that calved', async () => {
      const calving = await calve();
      const otherCow = await insertAnimal(database, member);

      expect(
        await refusal(insertAnimal(database, member, { mother_id: otherCow, calving_id: calving })),
      ).toBe('animals_calving_id_fkey');
    });

    it('refuses a calf with a calving but no mother', async () => {
      const calving = await calve();

      expect(await refusal(insertAnimal(database, member, { calving_id: calving }))).toBe(
        'animals_calving_id_check',
      );
    });

    it('accepts twins from one calving, saved before the calving in the same transaction', async () => {
      const calving = randomUUID();

      // One statement is one transaction, and the deferred key is checked when it ends.
      await database.query(
        `WITH twins AS (
           INSERT INTO animals (id, farm_id, sex, mother_id, calving_id, registered_by, registered_at)
           VALUES ($1, $3, 'F', $4, $2, $5, now()), ($6, $3, 'M', $4, $2, $5, now())
         )
         INSERT INTO calvings (id, farm_id, animal_id, occurred_on, registered_by, registered_at)
         VALUES ($2, $3, $4, '2026-07-12', $5, now())`,
        [randomUUID(), calving, member.farmId, cow, member.userId, randomUUID()],
      );

      const { rows } = await database.query<{ count: string }>(
        'SELECT count(*) FROM animals WHERE farm_id = $1 AND calving_id = $2',
        [member.farmId, calving],
      );
      expect(rows[0]?.count).toBe('2');
    });

    it('refuses a calf whose calving never arrives', async () => {
      expect(
        await refusal(insertAnimal(database, member, { mother_id: cow, calving_id: randomUUID() })),
      ).toBe('animals_calving_id_fkey');
    });

    it('refuses a negative stillborn count', async () => {
      expect(await refusal(calve({ stillborn_count: -1 }))).toBe('calvings_stillborn_count_check');
    });

    it('accepts a calving with only a stillborn calf', async () => {
      await expect(calve({ stillborn_count: 1 })).resolves.toBeTypeOf('string');
    });
  });

  describe('repeated events', () => {
    it('refuses a second weaning of the same calf', async () => {
      const calf = await insertAnimal(database, member);
      await wean(calf);

      expect(await refusal(wean(calf))).toBe('weanings_farm_id_calf_id_key');
    });

    it('accepts weaning a calf again after the first weaning was voided', async () => {
      const calf = await insertAnimal(database, member);
      await wean(calf, voided());

      await expect(wean(calf)).resolves.toBeTypeOf('string');
    });

    it('refuses a second loss of the same pregnancy', async () => {
      const pregnancy = await confirm(await inseminate());
      await lose(pregnancy);

      expect(await refusal(lose(pregnancy))).toBe('pregnancy_losses_farm_id_pregnancy_id_key');
    });

    it('accepts a loss again after the first one was voided', async () => {
      const pregnancy = await confirm(await inseminate());
      await lose(pregnancy, voided());

      await expect(lose(pregnancy)).resolves.toBeTypeOf('string');
    });

    it('accepts the same insemination, pregnancy and calving recorded twice', async () => {
      const first = await inseminate();
      await inseminate();
      await confirm(first);
      await confirm(first);
      await calve({ insemination_id: first });
      await calve({ insemination_id: first });

      const { rows } = await database.query<{ inseminations: string; calvings: string }>(
        `SELECT (SELECT count(*) FROM inseminations WHERE farm_id = $1) AS inseminations,
                (SELECT count(*) FROM calvings WHERE farm_id = $1) AS calvings`,
        [member.farmId],
      );
      expect(rows[0]).toEqual({ inseminations: '2', calvings: '2' });
    });
  });

  describe('values', () => {
    it.each([[''], [' Angus'], ['Angus ']])('refuses the father name %j', async (name) => {
      expect(await refusal(inseminate(cow, { father_name: name }))).toBe(
        'inseminations_father_name_check',
      );
    });

    it('accepts an insemination whose father was not written down', async () => {
      await expect(inseminate(cow, { father_name: null })).resolves.toBeTypeOf('string');
    });

    const halfVoided = { voided_at: new Date() };

    it.each([
      ['inseminations', () => inseminate(cow, halfVoided)],
      [
        'pregnancies',
        async () =>
          record('pregnancies', {
            animal_id: cow,
            insemination_id: await inseminate(),
            confirmed_on: '2025-12-01',
            ...halfVoided,
          }),
      ],
      ['pregnancy_losses', async () => lose(await confirm(await inseminate()), halfVoided)],
      ['calvings', () => calve(halfVoided)],
      ['weanings', async () => wean(await insertAnimal(database, member), halfVoided)],
    ])('refuses a row of %s voided without saying who voided it', async (table, insert) => {
      expect(await refusal(insert())).toBe(`${table}_voided_check`);
    });
  });
});
