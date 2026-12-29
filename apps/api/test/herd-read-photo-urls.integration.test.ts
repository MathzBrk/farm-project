import { randomUUID } from 'node:crypto';

import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { FakePhotoStorage } from '../src/modules/herd/application/ports/photo-storage.fake';
import { ReadPhotoUrls } from '../src/modules/herd/application/use-cases/read-photo-urls';
import { Database } from '../src/platform/database';
import { truncateAll } from './helpers/db';
import { insertPhoto, setFarmCover, voidedBy } from './helpers/herd';
import { createMemoryLogger } from './helpers/memory-logger';
import { insertAnimal, insertMember, type Member } from './helpers/records';

const KEY = 'farm/photo';
const UPLOADED_AT = '2026-12-25T18:30:15.123Z';

const database = new Database(process.env.DATABASE_URL ?? '', createMemoryLogger('silent').logger);
let member: Member;
let neighbor: Member;
let animal: string;
let storage: FakePhotoStorage;
let useCase: ReadPhotoUrls;

beforeEach(async () => {
  await truncateAll(database);
  member = await insertMember(database);
  neighbor = await insertMember(database);
  animal = await insertAnimal(database, member);
  storage = new FakePhotoStorage();
  useCase = new ReadPhotoUrls(database, storage);
});
afterAll(() => database.close());

describe('ReadPhotoUrls (integration)', () => {
  const uploaded = { uploaded_at: UPLOADED_AT };

  it('gives the address of each uploaded photo of the farm and leaves the others out', async () => {
    const shown = await insertPhoto(database, member, animal, { ...uploaded, storage_key: KEY });
    const onlyOnThePhone = await insertPhoto(database, member, animal);
    const undone = await insertPhoto(database, member, animal, {
      ...uploaded,
      ...voidedBy(member),
    });
    const ofTheNeighbor = await insertPhoto(
      database,
      neighbor,
      await insertAnimal(database, neighbor),
      uploaded,
    );
    const photoIds = [shown, onlyOnThePhone, undone, ofTheNeighbor, randomUUID()];

    const urls = await useCase.execute({ ...member, photoIds });

    expect(urls).toEqual([{ photoId: shown, url: 'https://storage.test/get/farm/photo' }]);
  });

  it('gives the address of the current cover together with photos of animals', async () => {
    const photoId = await insertPhoto(database, member, animal, { ...uploaded, storage_key: KEY });
    const [cover, coverBefore] = [randomUUID(), randomUUID()];
    await setFarmCover(database, member, coverBefore);
    await setFarmCover(database, member, cover);

    const urls = await useCase.execute({ ...member, photoIds: [coverBefore, cover, photoId] });

    expect(urls).toEqual([
      { photoId, url: 'https://storage.test/get/farm/photo' },
      { photoId: cover, url: `https://storage.test/get/${member.farmId}/farm/${cover}` },
    ]);
  });

  it('gives no address of a cover that was not asked for', async () => {
    await setFarmCover(database, member, randomUUID());

    const urls = await useCase.execute({ ...member, photoIds: [randomUUID()] });

    expect(urls).toEqual([]);
  });

  it('gives no address of the cover of another farm', async () => {
    const cover = randomUUID();
    await setFarmCover(database, neighbor, cover);

    const urls = await useCase.execute({ ...member, photoIds: [cover] });

    expect(urls).toEqual([]);
  });

  it('gives several addresses with one query', async () => {
    const photoIds = [
      await insertPhoto(database, member, animal, uploaded),
      await insertPhoto(database, member, animal, uploaded),
    ];
    const { logger, lines } = createMemoryLogger('debug');
    const watched = new Database(process.env.DATABASE_URL ?? '', logger);

    const urls = await new ReadPhotoUrls(watched, storage).execute({ ...member, photoIds });

    await watched.close();
    expect(urls.map(({ photoId }) => photoId).sort()).toEqual(photoIds.sort());
    expect(lines).toHaveLength(1);
  });
});
