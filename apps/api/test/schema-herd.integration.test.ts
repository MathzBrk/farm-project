import { randomUUID } from 'node:crypto';

import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { Database } from '../src/platform/database';
import { truncateAll } from './helpers/db';
import { createMemoryLogger } from './helpers/memory-logger';
import { insertAnimal, insertMember, insertRecord, type Member, refusal } from './helpers/records';

describe('schema: animals and animal photos (integration)', () => {
  const database = new Database(
    process.env.DATABASE_URL ?? '',
    createMemoryLogger('silent').logger,
  );
  let member: Member;

  beforeEach(async () => {
    await truncateAll(database);
    member = await insertMember(database);
  });
  afterAll(() => database.close());

  const insertPhoto = (animalId: string, row: Record<string, unknown> = {}) =>
    insertRecord(database, 'animal_photos', member, {
      animal_id: animalId,
      storage_key: randomUUID(),
      taken_on: '2026-07-12',
      ...row,
    });

  /** Sets columns of one animal of the member's farm. */
  async function updateAnimal(id: string, set: Record<string, unknown>): Promise<void> {
    const columns = Object.keys(set);
    const assignments = columns.map((column, index) => `${column} = $${String(index + 3)}`);
    await database.query(
      `UPDATE animals SET ${assignments.join(', ')} WHERE farm_id = $1 AND id = $2`,
      [member.farmId, id, ...Object.values(set)],
    );
  }

  const exit = (reason: string) => ({
    left_on: '2026-12-01',
    exit_reason: reason,
    exit_registered_by: member.userId,
    exit_registered_at: new Date(),
  });

  describe('links', () => {
    it('refuses a mother from another farm', async () => {
      const other = await insertMember(database);
      const mother = await insertAnimal(database, other);

      expect(await refusal(insertAnimal(database, member, { mother_id: mother }))).toBe(
        'animals_mother_id_fkey',
      );
    });

    it('refuses an author who is not a member of the farm', async () => {
      const other = await insertMember(database);

      expect(await refusal(insertAnimal(database, member, { registered_by: other.userId }))).toBe(
        'animals_registered_by_fkey',
      );
    });

    it('refuses an animal that is its own mother', async () => {
      const id = await insertAnimal(database, member);

      expect(await refusal(updateAnimal(id, { mother_id: id }))).toBe('animals_mother_id_check');
    });

    it('refuses a sex other than F or M', async () => {
      expect(await refusal(insertAnimal(database, member, { sex: 'X' }))).toBe('animals_sex_check');
    });

    it('refuses a photo of an animal from another farm', async () => {
      const other = await insertMember(database);
      const animal = await insertAnimal(database, other);

      expect(await refusal(insertPhoto(animal))).toBe('animal_photos_animal_id_fkey');
    });

    it('refuses two photos with the same storage key', async () => {
      const animal = await insertAnimal(database, member);
      await insertPhoto(animal, { storage_key: 'photos/1.jpg' });

      expect(await refusal(insertPhoto(animal, { storage_key: 'photos/1.jpg' }))).toBe(
        'animal_photos_storage_key_key',
      );
    });
  });

  describe('cover photo', () => {
    it('refuses a cover photo of another animal', async () => {
      const first = await insertAnimal(database, member);
      const second = await insertAnimal(database, member);
      const photo = await insertPhoto(second);

      expect(await refusal(updateAnimal(first, { cover_photo_id: photo }))).toBe(
        'animals_cover_photo_id_fkey',
      );
    });

    it('accepts an animal saved before its cover photo in the same transaction', async () => {
      const animal = randomUUID();
      const photo = randomUUID();

      // One statement is one transaction, and the deferred key is checked when it ends.
      await database.query(
        `WITH animal AS (
           INSERT INTO animals (id, farm_id, sex, cover_photo_id, registered_by, registered_at)
           VALUES ($1, $3, 'F', $2, $4, now())
         )
         INSERT INTO animal_photos (id, farm_id, animal_id, storage_key, taken_on, registered_by, registered_at)
         VALUES ($2, $3, $1, 'photos/cover.jpg', '2026-07-12', $4, now())`,
        [animal, photo, member.farmId, member.userId],
      );

      const { rows } = await database.query<{ cover_photo_id: string }>(
        'SELECT cover_photo_id FROM animals WHERE farm_id = $1 AND id = $2',
        [member.farmId, animal],
      );
      expect(rows[0]?.cover_photo_id).toBe(photo);
    });
  });

  describe('ear tag', () => {
    it('refuses an ear tag already used on the farm', async () => {
      await insertAnimal(database, member, { ear_tag: '42' });

      expect(await refusal(insertAnimal(database, member, { ear_tag: '42' }))).toBe(
        'animals_farm_id_ear_tag_key',
      );
    });

    it('accepts the same ear tag on another farm', async () => {
      const other = await insertMember(database);
      await insertAnimal(database, other, { ear_tag: '42' });

      await expect(insertAnimal(database, member, { ear_tag: '42' })).resolves.toBeTypeOf('string');
    });

    it('frees the ear tag once the animal leaves the farm', async () => {
      const sold = await insertAnimal(database, member, { ear_tag: '42' });
      await updateAnimal(sold, exit('sold'));

      await expect(insertAnimal(database, member, { ear_tag: '42' })).resolves.toBeTypeOf('string');
    });

    it('frees the ear tag of a voided animal', async () => {
      await insertAnimal(database, member, {
        ear_tag: '42',
        voided_at: new Date(),
        voided_by: member.userId,
      });

      await expect(insertAnimal(database, member, { ear_tag: '42' })).resolves.toBeTypeOf('string');
    });

    it('refuses undoing a sale while the ear tag is on another animal', async () => {
      const sold = await insertAnimal(database, member, { ear_tag: '42' });
      await updateAnimal(sold, exit('sold'));
      await insertAnimal(database, member, { ear_tag: '42' });

      expect(
        await refusal(
          updateAnimal(sold, {
            left_on: null,
            exit_reason: null,
            exit_registered_by: null,
            exit_registered_at: null,
          }),
        ),
      ).toBe('animals_farm_id_ear_tag_key');
    });

    it.each([[''], [' 42'], ['42 ']])('refuses the ear tag %j', async (earTag) => {
      expect(await refusal(insertAnimal(database, member, { ear_tag: earTag }))).toBe(
        'animals_ear_tag_check',
      );
    });

    it.each([[''], [' Angus']])('refuses the father name %j', async (name) => {
      expect(await refusal(insertAnimal(database, member, { father_name: name }))).toBe(
        'animals_father_name_check',
      );
    });
  });

  describe('leaving the farm', () => {
    it('accepts a sale with its price and buyer', async () => {
      const animal = await insertAnimal(database, member);

      await updateAnimal(animal, { ...exit('sold'), sale_price: 5000, buyer: 'Zé' });

      const { rows } = await database.query<{ exit_reason: string; sale_price: string }>(
        'SELECT exit_reason, sale_price FROM animals WHERE farm_id = $1 AND id = $2',
        [member.farmId, animal],
      );
      expect(rows[0]).toEqual({ exit_reason: 'sold', sale_price: '5000.00' });
    });

    it('accepts a death with its cause', async () => {
      const animal = await insertAnimal(database, member);

      await expect(
        updateAnimal(animal, { ...exit('died'), death_cause: 'picada de cobra' }),
      ).resolves.toBeUndefined();
    });

    it.each([['left_on'], ['exit_reason'], ['exit_registered_by'], ['exit_registered_at']])(
      'refuses an exit without %s',
      async (column) => {
        const animal = await insertAnimal(database, member);

        expect(await refusal(updateAnimal(animal, { ...exit('sold'), [column]: null }))).toBe(
          'animals_exit_check',
        );
      },
    );

    it.each([
      ['a reason other than sold or died', { exit_reason: 'lost' }, 'animals_exit_reason_check'],
      ['a date before the birth', { left_on: '2020-01-01' }, 'animals_left_on_check'],
      ['a sale price on a death', { exit_reason: 'died', sale_price: 10 }, 'animals_sale_check'],
      ['a buyer on a death', { exit_reason: 'died', buyer: 'Zé' }, 'animals_sale_check'],
      ['a negative price', { sale_price: -1 }, 'animals_sale_price_check'],
      ['a death cause on a sale', { death_cause: 'doença' }, 'animals_death_check'],
    ])('refuses an exit with %s', async (_, change, constraint) => {
      const animal = await insertAnimal(database, member, { born_on: '2021-03-01' });

      expect(await refusal(updateAnimal(animal, { ...exit('sold'), ...change }))).toBe(constraint);
    });

    it('refuses a sale price on an animal that did not leave', async () => {
      const animal = await insertAnimal(database, member);

      expect(await refusal(updateAnimal(animal, { sale_price: 10 }))).toBe('animals_sale_check');
    });
  });

  describe('voiding', () => {
    it('refuses an animal voided without saying who voided it', async () => {
      expect(await refusal(insertAnimal(database, member, { voided_at: new Date() }))).toBe(
        'animals_voided_check',
      );
    });

    it('refuses an animal with who voided it but no date', async () => {
      expect(await refusal(insertAnimal(database, member, { voided_by: member.userId }))).toBe(
        'animals_voided_check',
      );
    });

    it('refuses a photo voided without saying who voided it', async () => {
      const animal = await insertAnimal(database, member);

      expect(await refusal(insertPhoto(animal, { voided_at: new Date() }))).toBe(
        'animal_photos_voided_check',
      );
    });
  });
});
