import { randomUUID } from 'node:crypto';

import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { FakePhotoStorage } from '../src/modules/herd/application/ports/photo-storage.fake';
import { RequestPhotoUpload } from '../src/modules/herd/application/use-cases/request-photo-upload';
import { Database } from '../src/platform/database';
import { truncateAll } from './helpers/db';
import { insertPhoto, voidedBy } from './helpers/herd';
import { createMemoryLogger } from './helpers/memory-logger';
import { insertAnimal, insertMember, type Member } from './helpers/records';

const KEY = 'farm/photo';
const UPLOADED_AT = '2026-12-25T18:30:15.123Z';

const database = new Database(process.env.DATABASE_URL ?? '', createMemoryLogger('silent').logger);
let member: Member;
let neighbor: Member;
let animal: string;
let storage: FakePhotoStorage;
let useCase: RequestPhotoUpload;

beforeEach(async () => {
  await truncateAll(database);
  member = await insertMember(database);
  neighbor = await insertMember(database);
  animal = await insertAnimal(database, member);
  storage = new FakePhotoStorage();
  useCase = new RequestPhotoUpload(database, storage);
});
afterAll(() => database.close());

describe('RequestPhotoUpload (integration)', () => {
  it('gives an address for the key of the photo and the type of the file', async () => {
    const photoId = await insertPhoto(database, member, animal, { storage_key: KEY });

    const result = await useCase.execute({ ...member, photoId, contentType: 'image/webp' });

    expect(result).toEqual({
      ok: true,
      url: 'https://storage.test/put/farm/photo?type=image/webp',
    });
  });

  it('gives an address again while the upload was not confirmed', async () => {
    const photoId = await insertPhoto(database, member, animal, { storage_key: KEY });
    await useCase.execute({ ...member, photoId, contentType: 'image/jpeg' });

    const result = await useCase.execute({ ...member, photoId, contentType: 'image/jpeg' });

    expect(result).toMatchObject({ ok: true });
  });

  it('refuses to replace the file of a confirmed photo', async () => {
    const photoId = await insertPhoto(database, member, animal, { uploaded_at: UPLOADED_AT });

    const result = await useCase.execute({ ...member, photoId, contentType: 'image/jpeg' });

    expect(result).toEqual({ ok: false, error: 'ALREADY_UPLOADED' });
  });

  it('does not find a photo that was not registered', async () => {
    const photoId = randomUUID();

    const result = await useCase.execute({ ...member, photoId, contentType: 'image/jpeg' });

    expect(result).toEqual({ ok: false, error: 'NOT_FOUND' });
  });

  it('does not find a photo that was undone', async () => {
    const photoId = await insertPhoto(database, member, animal, voidedBy(member));

    const result = await useCase.execute({ ...member, photoId, contentType: 'image/jpeg' });

    expect(result).toEqual({ ok: false, error: 'NOT_FOUND' });
  });

  it('does not find a photo of another farm', async () => {
    const photoId = await insertPhoto(database, member, animal);

    const result = await useCase.execute({ ...neighbor, photoId, contentType: 'image/jpeg' });

    expect(result).toEqual({ ok: false, error: 'NOT_FOUND' });
  });
});
