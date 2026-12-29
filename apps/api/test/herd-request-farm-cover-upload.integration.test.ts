import { randomUUID } from 'node:crypto';

import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { FakePhotoStorage } from '../src/modules/herd/application/ports/photo-storage.fake';
import { RequestFarmCoverUpload } from '../src/modules/herd/application/use-cases/request-farm-cover-upload';
import { Database } from '../src/platform/database';
import { truncateAll } from './helpers/db';
import { insertPhoto, setFarmCover } from './helpers/herd';
import { createMemoryLogger } from './helpers/memory-logger';
import { insertAnimal, insertMember, type Member } from './helpers/records';

const database = new Database(process.env.DATABASE_URL ?? '', createMemoryLogger('silent').logger);
let member: Member;
let neighbor: Member;
let useCase: RequestFarmCoverUpload;

beforeEach(async () => {
  await truncateAll(database);
  member = await insertMember(database);
  neighbor = await insertMember(database);
  useCase = new RequestFarmCoverUpload(database, new FakePhotoStorage());
});
afterAll(() => database.close());

describe('RequestFarmCoverUpload (integration)', () => {
  const photoId = randomUUID();

  it('gives an address inside the farm, for the type of the file', async () => {
    const result = await useCase.execute({ ...member, photoId, contentType: 'image/webp' });

    expect(result).toEqual({
      ok: true,
      url: `https://storage.test/put/${member.farmId}/farm/${photoId}?type=image/webp`,
    });
  });

  it('gives an address when the farm already has another cover', async () => {
    await setFarmCover(database, member, randomUUID());

    const result = await useCase.execute({ ...member, photoId, contentType: 'image/jpeg' });

    expect(result).toMatchObject({ ok: true });
  });

  it('refuses to replace the file of the current cover', async () => {
    await setFarmCover(database, member, photoId);

    const result = await useCase.execute({ ...member, photoId, contentType: 'image/jpeg' });

    expect(result).toEqual({ ok: false, error: 'ALREADY_UPLOADED' });
  });

  it('does not take the cover of another farm as its own', async () => {
    await setFarmCover(database, neighbor, photoId);

    const result = await useCase.execute({ ...member, photoId, contentType: 'image/jpeg' });

    expect(result).toEqual({
      ok: true,
      url: `https://storage.test/put/${member.farmId}/farm/${photoId}?type=image/jpeg`,
    });
  });

  it('never gives the address of the photo of an animal', async () => {
    const animal = await insertAnimal(database, member);
    const ofAnimal = randomUUID();
    const animalKey = `${member.farmId}/${ofAnimal}`; // as `RegisterPhoto` saves it
    await insertPhoto(database, member, animal, { id: ofAnimal, storage_key: animalKey });

    const result = await useCase.execute({
      ...member,
      photoId: ofAnimal,
      contentType: 'image/jpeg',
    });

    expect(result).toMatchObject({ ok: true });
    expect(result).not.toMatchObject({ url: expect.stringContaining(animalKey) as string });
  });
});
