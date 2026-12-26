import { randomUUID } from 'node:crypto';

import type { SyncOperation } from '@family-herd/contracts/sync';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { RegisterPhoto } from '../src/modules/herd/application/use-cases/register-photo';
import { SetCoverPhoto } from '../src/modules/herd/application/use-cases/set-cover-photo';
import { Database } from '../src/platform/database';
import { truncateAll } from './helpers/db';
import {
  anOperation,
  contextOf,
  insertPhoto,
  REGISTERED_AT,
  rowOf,
  rowsOf,
  soldOn,
  TODAY,
  voidedBy,
} from './helpers/herd';
import { holdUndo, waitUntilBlocked } from './helpers/locks';
import { createMemoryLogger } from './helpers/memory-logger';
import { insertAnimal, insertMember, type Member } from './helpers/records';

const database = new Database(process.env.DATABASE_URL ?? '', createMemoryLogger('silent').logger);
let member: Member;
let neighbor: Member;
let animal: string;

beforeEach(async () => {
  await truncateAll(database);
  member = await insertMember(database);
  neighbor = await insertMember(database);
  animal = await insertAnimal(database, member);
});
afterAll(() => database.close());

describe('RegisterPhoto (integration)', () => {
  type NewPhoto = Extract<SyncOperation, { type: 'registerPhoto' }>['data'];

  const useCase = new RegisterPhoto(database);

  const aNewPhoto = (data: Partial<NewPhoto> = {}): NewPhoto => ({
    photoId: randomUUID(),
    animalId: animal,
    takenOn: '2026-07-12',
    ...data,
  });

  it('saves a photo as not uploaded, with a place for its file', async () => {
    const data = aNewPhoto();
    const operation = anOperation('registerPhoto', data);

    const result = await useCase.execute(operation, contextOf(member));

    const photo = await rowOf(database, 'animal_photos', data.photoId);
    expect(result).toEqual({ status: 'applied', warnings: [] });
    expect(photo).toMatchObject({
      farm_id: member.farmId,
      animal_id: animal,
      storage_key: `${member.farmId}/${data.photoId}`,
      taken_on: '2026-07-12',
      uploaded_at: null,
      registered_by: member.userId,
    });
    expect(new Date(String(photo.registered_at)).toISOString()).toBe(REGISTERED_AT);
  });

  it('saves a photo of an animal that left the farm', async () => {
    const sold = await insertAnimal(database, member, soldOn(member, '2026-06-01'));
    const data = aNewPhoto({ animalId: sold, takenOn: TODAY });
    const operation = anOperation('registerPhoto', data);

    const result = await useCase.execute(operation, contextOf(member));

    expect(result).toEqual({ status: 'applied', warnings: [] });
  });

  it('refuses a photo from the future and saves nothing', async () => {
    const operation = anOperation('registerPhoto', aNewPhoto({ takenOn: '2026-12-27' }));

    const result = await useCase.execute(operation, contextOf(member));

    expect(result).toEqual({ status: 'rejected', code: 'DATE_IN_FUTURE' });
    expect(await rowsOf(database, 'animal_photos')).toEqual([]);
  });

  it('does not find an animal that was undone', async () => {
    const undone = await insertAnimal(database, member, voidedBy(member));
    const operation = anOperation('registerPhoto', aNewPhoto({ animalId: undone }));

    const result = await useCase.execute(operation, contextOf(member));

    expect(result).toEqual({ status: 'rejected', code: 'RECORD_NOT_FOUND' });
  });

  it('does not find an animal of another farm', async () => {
    const strange = await insertAnimal(database, neighbor);
    const operation = anOperation('registerPhoto', aNewPhoto({ animalId: strange }));

    const result = await useCase.execute(operation, contextOf(member));

    expect(result).toEqual({ status: 'rejected', code: 'RECORD_NOT_FOUND' });
    expect(await rowsOf(database, 'animal_photos')).toEqual([]);
  });

  it('applies the same photo again, undone or not, without checking it', async () => {
    const id = await insertPhoto(database, member, animal, voidedBy(member));
    const before = await rowsOf(database, 'animal_photos');
    const data = aNewPhoto({ photoId: id, takenOn: '2026-12-27' });
    const operation = anOperation('registerPhoto', data);

    const result = await useCase.execute(operation, contextOf(member));

    expect(result).toEqual({ status: 'applied', warnings: [] });
    expect(await rowsOf(database, 'animal_photos')).toEqual(before);
  });

  it('refuses an id already used on another farm', async () => {
    const strange = await insertAnimal(database, neighbor);
    const id = await insertPhoto(database, neighbor, strange);
    const before = await rowsOf(database, 'animal_photos');
    const operation = anOperation('registerPhoto', aNewPhoto({ photoId: id }));

    const result = await useCase.execute(operation, contextOf(member));

    expect(result).toEqual({ status: 'rejected', code: 'INVALID_OPERATION' });
    expect(await rowsOf(database, 'animal_photos')).toEqual(before);
  });

  it('waits for the animal to be undone by someone else and does not find it', async () => {
    const release = await holdUndo(database, member, animal);
    const operation = anOperation('registerPhoto', aNewPhoto());

    const pending = useCase.execute(operation, contextOf(member));
    await waitUntilBlocked(database, 1);
    await release();
    const result = await pending;

    expect(result).toEqual({ status: 'rejected', code: 'RECORD_NOT_FOUND' });
  });
});

describe('SetCoverPhoto (integration)', () => {
  const useCase = new SetCoverPhoto(database);

  it.each([
    ['already uploaded', '2026-07-13T10:00:00.000Z'],
    ['not uploaded yet', null],
  ])('uses a photo that is %s', async (_case, uploadedAt) => {
    const photo = await insertPhoto(database, member, animal, { uploaded_at: uploadedAt });
    const before = await rowOf(database, 'animals', animal);
    const operation = anOperation('setCoverPhoto', { animalId: animal, photoId: photo });

    const result = await useCase.execute(operation, contextOf(member));

    expect(result).toEqual({ status: 'applied', warnings: [] });
    expect(await rowOf(database, 'animals', animal)).toEqual({ ...before, cover_photo_id: photo });
  });

  it('goes back to the latest photo', async () => {
    const photo = await insertPhoto(database, member, animal);
    await database.query('UPDATE animals SET cover_photo_id = $2 WHERE id = $1', [animal, photo]);
    const operation = anOperation('setCoverPhoto', { animalId: animal, photoId: null });

    const result = await useCase.execute(operation, contextOf(member));

    expect(result).toEqual({ status: 'applied', warnings: [] });
    expect(await rowOf(database, 'animals', animal)).toMatchObject({ cover_photo_id: null });
  });

  it('does not find a photo of another animal', async () => {
    const other = await insertAnimal(database, member);
    const photo = await insertPhoto(database, member, other);
    const operation = anOperation('setCoverPhoto', { animalId: animal, photoId: photo });

    const result = await useCase.execute(operation, contextOf(member));

    expect(result).toEqual({ status: 'rejected', code: 'RECORD_NOT_FOUND' });
    expect(await rowOf(database, 'animals', animal)).toMatchObject({ cover_photo_id: null });
  });

  it('does not find a photo that was undone', async () => {
    const photo = await insertPhoto(database, member, animal, voidedBy(member));
    const operation = anOperation('setCoverPhoto', { animalId: animal, photoId: photo });

    const result = await useCase.execute(operation, contextOf(member));

    expect(result).toEqual({ status: 'rejected', code: 'RECORD_NOT_FOUND' });
  });

  it('does not find or change an animal of another farm', async () => {
    const strange = await insertAnimal(database, neighbor);
    const photo = await insertPhoto(database, neighbor, strange);
    const operation = anOperation('setCoverPhoto', { animalId: strange, photoId: photo });

    const result = await useCase.execute(operation, contextOf(member));

    expect(result).toEqual({ status: 'rejected', code: 'RECORD_NOT_FOUND' });
    expect(await rowOf(database, 'animals', strange)).toMatchObject({ cover_photo_id: null });
  });

  it('waits for the animal to be undone by someone else and does not find it', async () => {
    const release = await holdUndo(database, member, animal);
    const operation = anOperation('setCoverPhoto', { animalId: animal, photoId: null });

    const pending = useCase.execute(operation, contextOf(member));
    await waitUntilBlocked(database, 1);
    await release();
    const result = await pending;

    expect(result).toEqual({ status: 'rejected', code: 'RECORD_NOT_FOUND' });
  });
});
