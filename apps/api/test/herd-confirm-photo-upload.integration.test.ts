import { randomUUID } from 'node:crypto';

import { MAX_PHOTO_BYTES } from '@family-herd/contracts/herd';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { FakePhotoStorage } from '../src/modules/herd/application/ports/photo-storage.fake';
import { ConfirmPhotoUpload } from '../src/modules/herd/application/use-cases/confirm-photo-upload';
import { Database } from '../src/platform/database';
import { truncateAll } from './helpers/db';
import { insertPhoto, rowOf, voidedBy } from './helpers/herd';
import { createMemoryLogger } from './helpers/memory-logger';
import { insertAnimal, insertMember, type Member } from './helpers/records';

const KEY = 'farm/photo';
const UPLOADED_AT = '2026-12-25T18:30:15.123Z';

const database = new Database(process.env.DATABASE_URL ?? '', createMemoryLogger('silent').logger);
let member: Member;
let neighbor: Member;
let animal: string;
let storage: FakePhotoStorage;
let useCase: ConfirmPhotoUpload;

beforeEach(async () => {
  await truncateAll(database);
  member = await insertMember(database);
  neighbor = await insertMember(database);
  animal = await insertAnimal(database, member);
  storage = new FakePhotoStorage();
  useCase = new ConfirmPhotoUpload(database, storage);
});
afterAll(() => database.close());

describe('ConfirmPhotoUpload (integration)', () => {
  const aJpeg = { size: 1_000, contentType: 'image/jpeg' };

  const uploadedAtOf = async (photoId: string) =>
    (await rowOf(database, 'animal_photos', photoId)).uploaded_at;

  it.each([
    ['a photo', aJpeg],
    ['a photo of exactly 5 MB', { size: MAX_PHOTO_BYTES, contentType: 'image/webp' }],
  ])('saves when %s was uploaded', async (_name, file) => {
    const photoId = await insertPhoto(database, member, animal, { storage_key: KEY });
    storage.files.set(KEY, file);

    const result = await useCase.execute({ ...member, photoId });

    const saved = new Date(String(await uploadedAtOf(photoId))).toISOString();
    expect(result).toEqual({ ok: true, uploadedAt: saved });
    expect(storage.files.has(KEY)).toBe(true);
  });

  it.each([
    ['there is no file', undefined],
    ['the file is empty', { size: 0, contentType: 'image/jpeg' }],
  ])('stays as not uploaded when %s', async (_name, file) => {
    const photoId = await insertPhoto(database, member, animal, { storage_key: KEY });
    if (file) storage.files.set(KEY, file);

    const result = await useCase.execute({ ...member, photoId });

    expect(result).toEqual({ ok: false, error: 'NO_FILE' });
    expect(await uploadedAtOf(photoId)).toBeNull();
  });

  it.each([
    ['TOO_LARGE', { size: MAX_PHOTO_BYTES + 1, contentType: 'image/jpeg' }],
    ['WRONG_TYPE', { size: 1_000, contentType: 'application/pdf' }],
    ['WRONG_TYPE', { size: 1_000, contentType: undefined }],
  ])('deletes a refused file and stays as not uploaded (%s, %o)', async (error, file) => {
    const photoId = await insertPhoto(database, member, animal, { storage_key: KEY });
    storage.files.set(KEY, file);

    const result = await useCase.execute({ ...member, photoId });

    expect(result).toEqual({ ok: false, error });
    expect(storage.files.has(KEY)).toBe(false);
    expect(await uploadedAtOf(photoId)).toBeNull();
  });

  it('answers the first instant when it was already confirmed, without the storage', async () => {
    const photoId = await insertPhoto(database, member, animal, { uploaded_at: UPLOADED_AT });

    const result = await useCase.execute({ ...member, photoId });

    expect(result).toEqual({ ok: true, uploadedAt: UPLOADED_AT });
  });

  it('answers the same instant to two phones that confirm at once', async () => {
    const photoId = await insertPhoto(database, member, animal, { storage_key: KEY });
    const bothAsked = Promise.withResolvers<undefined>();
    let asked = 0;
    // Nobody saves before both have read the photo as not uploaded.
    storage.findFile = async () => {
      asked += 1;
      if (asked === 2) bothAsked.resolve(undefined);
      await bothAsked.promise;
      return aJpeg;
    };

    const [first, second] = await Promise.all([
      useCase.execute({ ...member, photoId }),
      useCase.execute({ ...member, photoId }),
    ]);

    expect(first).toMatchObject({ ok: true });
    expect(second).toEqual(first);
  });

  it('does not mark a photo undone while the storage was asked', async () => {
    const photoId = await insertPhoto(database, member, animal, { storage_key: KEY });
    storage.findFile = async () => {
      await database.query(
        'UPDATE animal_photos SET voided_at = now(), voided_by = $3 WHERE farm_id = $1 AND id = $2',
        [member.farmId, photoId, member.userId],
      );
      return aJpeg;
    };

    const result = await useCase.execute({ ...member, photoId });

    expect(result).toEqual({ ok: false, error: 'NOT_FOUND' });
    expect(await uploadedAtOf(photoId)).toBeNull();
  });

  it('marks nothing when the storage fails', async () => {
    const photoId = await insertPhoto(database, member, animal, { storage_key: KEY });
    storage.findFile = () => Promise.reject(new Error('storage is down'));

    const result = useCase.execute({ ...member, photoId });

    await expect(result).rejects.toThrow('storage is down');
    expect(await uploadedAtOf(photoId)).toBeNull();
  });

  it('does not find a photo that was not registered', async () => {
    const result = await useCase.execute({ ...member, photoId: randomUUID() });

    expect(result).toEqual({ ok: false, error: 'NOT_FOUND' });
  });

  it('does not find a photo that was undone', async () => {
    const photoId = await insertPhoto(database, member, animal, voidedBy(member));

    const result = await useCase.execute({ ...member, photoId });

    expect(result).toEqual({ ok: false, error: 'NOT_FOUND' });
  });

  it('does not find, mark or delete a photo of another farm', async () => {
    const photoId = await insertPhoto(database, member, animal, { storage_key: KEY });
    storage.files.set(KEY, { size: MAX_PHOTO_BYTES + 1, contentType: 'image/jpeg' });

    const result = await useCase.execute({ ...neighbor, photoId });

    expect(result).toEqual({ ok: false, error: 'NOT_FOUND' });
    expect(storage.files.has(KEY)).toBe(true);
    expect(await uploadedAtOf(photoId)).toBeNull();
  });
});
