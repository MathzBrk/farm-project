import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { logger } from '@/lib/logger';
import { sampleHerd } from '@/mock/sample-herd';
import { ANIMAL, MEMBER } from '@/mock/sample-ids';

import { aSession, aSignIn, photoFiles, photoOf } from '../../test/phone-data';
import { FakeApi } from './api.fake';
import { Phone } from './phone';
import { PhoneStore } from './phone-store';

const now = () => new Date('2026-12-14T15:00:00.000Z');
const UPLOADED_AT = '2026-12-14T12:00:00.000Z';
const sample = sampleHerd('2026-12-14');
const herd = {
  ...sample,
  photos: sample.photos.map((photo) => ({ ...photo, uploadedAt: UPLOADED_AT })),
};
const photosOf = (animalId: string) =>
  herd.photos.filter((photo) => photo.animalId === animalId).map(({ id }) => id);
const [olderOfEstrela = '', coverOfEstrela = ''] = photosOf(ANIMAL.estrela);
const [olderOfMimosa = '', coverOfMimosa = ''] = photosOf(ANIMAL.mimosa);
const NOT_COVERS = [olderOfEstrela, olderOfMimosa];
const COVERS = herd.photos.map(({ id }) => id).filter((id) => !NOT_COVERS.includes(id));

/** A family that already has every photo in the storage. */
function newApi(farm = herd): FakeApi {
  const api = new FakeApi(farm, aSignIn());
  for (const { id } of farm.photos) api.files.set(id, photoFiles(id).full);
  return api;
}

/** The phone of Rosana, who already received the farm but none of its photos. */
async function phoneOfRosana(api: FakeApi, store = new PhoneStore()): Promise<Phone> {
  await store.signIn(aSession());
  await store.receive(api.farm, await store.load());
  const phone = new Phone(store, api, now);
  await phone.open();
  return phone;
}

const photosHere = async () => (await new PhoneStore().load()).photos.map(({ id }) => id);
/** Time for a round of photos to end. */
const aWhile = () => new Promise((resolve) => setTimeout(resolve, 80));

describe('Phone, receiving photos', () => {
  beforeEach(() => {
    globalThis.indexedDB = new IDBFactory();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('gives a new phone every cover, and nothing else', async () => {
    const api = newApi();
    const phone = await phoneOfRosana(api);

    await phone.sync();

    await vi.waitFor(async () => {
      expect((await photosHere()).toSorted()).toEqual(COVERS.toSorted());
      expect(phone.getSnapshot().photosHere.small.size).toBe(COVERS.length);
    });
    expect(await (await phone.readPhoto(coverOfMimosa))?.text()).toBe(`full ${coverOfMimosa}`);
    expect(api.askedPhotos.every(({ length }) => length <= 5)).toBe(true);
  });

  it('receives the animals that left after those on the farm', async () => {
    const api = newApi();
    const phone = await phoneOfRosana(api);

    await phone.sync();

    await vi.waitUntil(() => api.receivedFiles.length === COVERS.length);
    expect(api.receivedFiles.at(-1)).toBe(photosOf(ANIMAL.malhada)[0]);
  });

  it('receives nothing twice', async () => {
    const api = newApi();
    const phone = await phoneOfRosana(api);
    await phone.sync();
    await vi.waitUntil(() => phone.getSnapshot().photosHere.small.size === COVERS.length);

    await phone.sync();

    await aWhile();
    expect(api.receivedFiles).toHaveLength(COVERS.length);
  });

  it('receives the other photos of an animal when it is opened', async () => {
    const api = newApi();
    const phone = await phoneOfRosana(api);

    await phone.markOpened(ANIMAL.mimosa);

    await vi.waitFor(async () => {
      expect(await photosHere()).toEqual(expect.arrayContaining([olderOfMimosa, coverOfMimosa]));
    });
    expect(api.receivedFiles.slice(0, 2)).toEqual([coverOfMimosa, olderOfMimosa]);
  });

  it('receives next the photos of an animal opened in the middle', async () => {
    const api = newApi();
    const phone = await phoneOfRosana(api);
    api.duringReceive = () => phone.markOpened(ANIMAL.mimosa);

    await phone.sync();

    await vi.waitUntil(() => api.receivedFiles.length >= 3);
    expect(api.receivedFiles.slice(1, 3)).toEqual([coverOfMimosa, olderOfMimosa]);
  });

  it('tries again when the same animal is opened again', async () => {
    const api = newApi();
    const phone = await phoneOfRosana(api);
    api.storageProblem = 'unreachable';
    await phone.markOpened(ANIMAL.mimosa);
    await vi.waitUntil(() => api.receivedFiles.length === 2);
    await aWhile();
    api.storageProblem = null;

    await phone.markOpened(ANIMAL.mimosa);

    await vi.waitFor(async () => {
      expect(await photosHere()).toContain(olderOfMimosa);
    });
  });

  it('asks for nothing when the photos of the animal are already here', async () => {
    const api = newApi();
    const phone = await phoneOfRosana(api);
    await phone.markOpened(ANIMAL.mimosa);
    await vi.waitUntil(() => phone.getSnapshot().photosHere.small.size === COVERS.length + 1);
    await aWhile();
    const asked = api.askedPhotos.length;

    await phone.markOpened(ANIMAL.mimosa);

    await aWhile();
    expect(api.askedPhotos).toHaveLength(asked);
  });

  it('receives the photo before while the latest was not sent', async () => {
    const api = newApi({
      ...herd,
      photos: herd.photos.map((photo) =>
        photo.id === coverOfEstrela ? { ...photo, uploadedAt: null as never } : photo,
      ),
    });
    const phone = await phoneOfRosana(api);

    await phone.sync();

    await vi.waitFor(async () => {
      expect(await photosHere()).toContain(olderOfEstrela);
    });
    expect(api.askedPhotos.flat()).not.toContain(coverOfEstrela);
  });

  it('says that photos are arriving only while they are', async () => {
    const api = newApi();
    const phone = await phoneOfRosana(api);
    const slow = Promise.withResolvers<undefined>();
    api.duringReceive = () => slow.promise;
    await phone.sync();
    await vi.waitUntil(() => phone.getSnapshot().photosHere.isReceiving);

    slow.resolve(undefined);

    await vi.waitFor(() => {
      expect(phone.getSnapshot().photosHere.isReceiving).toBe(false);
    });
  });

  it('goes on after a file that cannot be opened', async () => {
    vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
    vi.spyOn(HTMLImageElement.prototype, 'decode').mockRejectedValueOnce(new Error('Broken'));
    const api = newApi();
    const phone = await phoneOfRosana(api);

    await phone.sync();

    // The first one is the cover of Estrela, so the photo before it comes in its place.
    const expected = COVERS.map((id) => (id === coverOfEstrela ? olderOfEstrela : id));
    await vi.waitFor(async () => {
      expect((await photosHere()).toSorted()).toEqual(expected.toSorted());
    });
    await aWhile();
    expect(api.receivedFiles).toHaveLength(COVERS.length + 1);
  });

  it('still receives when one photo of this phone does not go', async () => {
    const api = newApi();
    const mine = '019b0000-0000-7000-8000-000000000001';
    api.lostFiles.add(mine);
    const phone = await phoneOfRosana(api);

    await phone.record([photoOf(mine)], new Map([[mine, photoFiles()]]));

    await vi.waitFor(async () => {
      expect(await photosHere()).toEqual(expect.arrayContaining([mine, coverOfEstrela]));
    });
  });

  it('stops after two failures of the storage in a row', async () => {
    const api = newApi();
    api.storageProblem = 'unreachable';
    const phone = await phoneOfRosana(api);

    await phone.sync();

    await vi.waitUntil(() => api.receivedFiles.length === 2);
    await aWhile();
    expect(api.receivedFiles).toHaveLength(2);
    expect(phone.getSnapshot().sending.status).toBe('sent');
  });

  it('shows the photo before one that cannot be opened, which it does not receive again', async () => {
    vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
    const api = newApi();
    const phone = await phoneOfRosana(api);
    api.duringReceive = () => {
      vi.spyOn(HTMLImageElement.prototype, 'decode').mockRejectedValueOnce(new Error('Broken'));
      return Promise.resolve();
    };
    await phone.markOpened(ANIMAL.mimosa);
    await vi.waitUntil(() => phone.getSnapshot().photosHere.small.size === COVERS.length);

    await phone.sync();

    await aWhile();
    expect(await photosHere()).toContain(olderOfMimosa);
    expect(api.receivedFiles.filter((id) => id === coverOfMimosa)).toHaveLength(1);
  });

  it('receives the photos for who entered in the middle', async () => {
    const api = newApi();
    const junior = { id: MEMBER.junior, name: 'Junior' };
    api.invitations.set('JUNIOR', aSignIn({ token: 'other', person: junior }));
    const phone = await phoneOfRosana(api);
    api.duringReceive = () => phone.signIn({ link: 'JUNIOR' });

    await phone.sync();

    await vi.waitFor(async () => {
      expect((await photosHere()).toSorted()).toEqual(COVERS.toSorted());
    });
    expect(phone.getSnapshot().session?.person).toEqual(junior);
  });

  describe('on a full phone', () => {
    /** It has space for a number of photos, all of the same size. */
    class SmallStore extends PhoneStore {
      capacity = Infinity;

      override async keepReceived(...args: Parameters<PhoneStore['keepReceived']>): Promise<void> {
        const [, , , replaced] = args;
        const others = (await this.load()).photos.filter(({ id }) => id !== replaced);
        if (others.length >= this.capacity) {
          throw new DOMException('No space left', 'QuotaExceededError');
        }
        await super.keepReceived(...args);
      }

      override makeRoom(photoIds: readonly string[]): Promise<boolean> {
        return super.makeRoom(photoIds, 1);
      }
    }

    it('stops without a loop and without a message', async () => {
      const api = newApi();
      const store = new SmallStore();
      store.capacity = 3;
      const phone = await phoneOfRosana(api, store);

      await phone.sync();

      await vi.waitUntil(() => api.receivedFiles.length === 4);
      await aWhile();
      expect(await photosHere()).toHaveLength(3);
      expect(api.receivedFiles).toHaveLength(4);
      expect(phone.getSnapshot()).toMatchObject({ notices: [], sending: { status: 'sent' } });
    });

    it('gives the place of a photo that is not a cover to a cover', async () => {
      const api = newApi();
      const store = new SmallStore();
      store.capacity = COVERS.length;
      const phone = await phoneOfRosana(api, store);

      await phone.markOpened(ANIMAL.mimosa);

      await vi.waitFor(async () => {
        expect((await photosHere()).toSorted()).toEqual(COVERS.toSorted());
      });
    });

    it('does not take the place of a cover for a photo that is not one', async () => {
      const api = newApi();
      const store = new SmallStore();
      store.capacity = COVERS.length;
      const phone = await phoneOfRosana(api, store);
      await phone.sync();
      await vi.waitUntil(() => phone.getSnapshot().photosHere.small.size === COVERS.length);

      await phone.markOpened(ANIMAL.mimosa);

      await vi.waitUntil(() => api.receivedFiles.includes(olderOfMimosa));
      await aWhile();
      expect((await photosHere()).toSorted()).toEqual(COVERS.toSorted());
    });

    it('receives nothing again at the next sync', async () => {
      const api = newApi();
      const store = new SmallStore();
      store.capacity = 3;
      const phone = await phoneOfRosana(api, store);
      await phone.sync();
      await vi.waitUntil(() => api.receivedFiles.length === 4);
      await aWhile();

      await phone.sync();

      await aWhile();
      expect(api.receivedFiles).toHaveLength(4);
    });

    it('tries again for who enters after someone whose photos did not fit', async () => {
      const api = newApi();
      const junior = { id: MEMBER.junior, name: 'Junior' };
      api.invitations.set('JUNIOR', aSignIn({ token: 'other', person: junior }));
      const store = new SmallStore();
      store.capacity = 3;
      const phone = await phoneOfRosana(api, store);
      await phone.sync();
      await vi.waitUntil(() => api.receivedFiles.length === 4);
      await aWhile();

      await phone.signIn({ link: 'JUNIOR' });

      await vi.waitFor(async () => {
        expect(await photosHere()).toHaveLength(3);
      });
      expect(phone.getSnapshot().session?.person).toEqual(junior);
    });

    it('keeps the cover before when the newer one does not fit even in its place', async () => {
      const older = { ...herd, photos: herd.photos.filter(({ id }) => id !== coverOfMimosa) };
      const api = newApi(older);
      const store = new SmallStore();
      const phone = await phoneOfRosana(api, store);
      await phone.sync();
      await vi.waitUntil(() => phone.getSnapshot().photosHere.small.size === COVERS.length);
      store.capacity = COVERS.length - 1;
      api.files.set(coverOfMimosa, photoFiles(coverOfMimosa).full);
      api.farm = herd;

      await phone.sync();

      await vi.waitUntil(() => api.receivedFiles.includes(coverOfMimosa));
      await aWhile();
      expect(await photosHere()).toContain(olderOfMimosa);
    });

    it('gives the place of the cover before to a newer one of the same animal', async () => {
      const older = { ...herd, photos: herd.photos.filter(({ id }) => id !== coverOfMimosa) };
      const api = newApi(older);
      const store = new SmallStore();
      const phone = await phoneOfRosana(api, store);
      await phone.sync();
      await vi.waitUntil(() => phone.getSnapshot().photosHere.small.size === COVERS.length);
      store.capacity = COVERS.length;
      api.files.set(coverOfMimosa, photoFiles(coverOfMimosa).full);
      api.farm = herd;

      await phone.sync();

      await vi.waitFor(async () => {
        expect((await photosHere()).toSorted()).toEqual(COVERS.toSorted());
      });
    });
  });
});
