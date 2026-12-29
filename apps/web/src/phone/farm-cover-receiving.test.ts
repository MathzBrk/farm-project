import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { logger } from '@/lib/logger';
import { sampleHerd } from '@/mock/sample-herd';
import { ANIMAL } from '@/mock/sample-ids';

import { aSession, aSignIn, noteOf, photoFiles } from '../../test/phone-data';
import { FakeApi } from './api.fake';
import { Phone } from './phone';
import { PhoneStore } from './phone-store';

const now = () => new Date('2026-12-14T15:00:00.000Z');
const sample = sampleHerd('2026-12-14');
const [BEFORE = '', COVER = '', MINE = ''] = [1, 2, 3].map(
  (n) => `019b0000-0000-7000-8000-00000000000${String(n)}`,
);
/** The farm of the sample, with every photo already on the server. */
const herd = {
  ...sample,
  farmCoverId: COVER,
  photos: sample.photos.map((photo) => ({ ...photo, uploadedAt: '2026-12-14T12:00:00.000Z' })),
};
const photosOf = (animalId: string) =>
  herd.photos.filter((photo) => photo.animalId === animalId).map(({ id }) => id);
const [olderOfEstrela = '', coverOfEstrela = ''] = photosOf(ANIMAL.estrela);
const [olderOfMimosa = '', coverOfMimosa = ''] = photosOf(ANIMAL.mimosa);

function newApi(farm = herd): FakeApi {
  const api = new FakeApi(farm, aSignIn());
  for (const id of [BEFORE, COVER, ...farm.photos.map((photo) => photo.id)]) {
    api.files.set(id, photoFiles(id).full);
  }
  return api;
}

/** The phone of Rosana, with these photos already received. `BEFORE` was the one of the farm. */
async function phoneOfRosana(
  api: FakeApi,
  received: readonly string[] = [],
  store = new PhoneStore(),
): Promise<Phone> {
  await store.signIn(aSession());
  await store.receive({ ...api.farm, farmCoverId: BEFORE }, await store.load());
  for (const id of received) await store.keepReceived(id, photoFiles(id), aSession());
  await store.receive(api.farm, await store.load());
  const phone = new Phone(store, api, now);
  await phone.open();
  return phone;
}

const photosHere = async () =>
  (await new PhoneStore().load()).photos.map(({ id }) => id).toSorted();
const timesReceived = (api: FakeApi, photoId: string) =>
  api.receivedFiles.filter((id) => id === photoId).length;
/** Time for a round of photos to end. */
const aWhile = () => new Promise((resolve) => setTimeout(resolve, 80));

describe('Phone, receiving the photo of the farm', () => {
  beforeEach(() => {
    globalThis.indexedDB = new IDBFactory();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('comes after the photos of the animal opened, and before the other covers', async () => {
    const api = newApi();
    const phone = await phoneOfRosana(api);

    await phone.markOpened(ANIMAL.mimosa);

    await vi.waitUntil(() => api.receivedFiles.length > 3);
    expect(api.receivedFiles.slice(0, 3)).toEqual([coverOfMimosa, olderOfMimosa, COVER]);
    expect(await photosHere()).toContain(COVER);
  });

  it('comes only once', async () => {
    const api = newApi();
    const phone = await phoneOfRosana(api);
    await phone.sync();
    await vi.waitUntil(() => phone.getSnapshot().photosHere.small.has(COVER));
    await aWhile();

    await phone.sync();

    await aWhile();
    expect(timesReceived(api, COVER)).toBe(1);
  });

  it('takes the place of the one before when someone else changes it', async () => {
    const api = newApi({ ...herd, farmCoverId: BEFORE });
    const phone = await phoneOfRosana(api, [BEFORE]);
    await api.confirmFarmCover('token', COVER);

    await phone.sync();

    await vi.waitFor(async () => {
      expect(await photosHere()).toContain(COVER);
    });
    expect(await photosHere()).not.toContain(BEFORE);
  });

  it('leaves the one before while the storage fails', async () => {
    const api = newApi();
    api.storageProblem = 'unreachable';
    const phone = await phoneOfRosana(api, [BEFORE]);

    await phone.sync();

    await vi.waitUntil(() => api.receivedFiles.length === 2);
    await aWhile();
    expect(await photosHere()).toEqual([BEFORE]);
  });

  it('leaves the one before when the new one does not open', async () => {
    vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
    vi.spyOn(HTMLImageElement.prototype, 'decode').mockRejectedValueOnce(new Error('Broken'));
    const api = newApi();
    const phone = await phoneOfRosana(api, [BEFORE]);

    await phone.sync();

    await vi.waitFor(async () => {
      expect(await photosHere()).toContain(coverOfEstrela);
    });
    await aWhile();
    expect(await photosHere()).toContain(BEFORE);
    expect(timesReceived(api, COVER)).toBe(1);
  });

  describe('on a full phone', () => {
    const full = () => new DOMException('No space left', 'QuotaExceededError');

    /** It has space for a number of photos, all of the same size. */
    class SmallStore extends PhoneStore {
      capacity = Infinity;

      override async keepReceived(...args: Parameters<PhoneStore['keepReceived']>): Promise<void> {
        const [photoId, , , replaced] = args;
        const { photos, herd: farm } = await this.load();
        const isOfFarm = farm?.farmCoverId === photoId;
        const others = photos.filter(
          ({ id, state, isFarmCover }) =>
            id !== replaced && !(isOfFarm && isFarmCover && state === 'sent'),
        );
        if (others.length >= this.capacity) throw full();
        await super.keepReceived(...args);
      }

      override async add(...args: Parameters<PhoneStore['add']>): Promise<void> {
        if ((await this.load()).photos.length > this.capacity) throw full();
        await super.add(...args);
      }

      override makeRoom(photoIds: readonly string[]): Promise<boolean> {
        return super.makeRoom(photoIds, 1);
      }
    }

    it('still comes after a photo of the animal opened did not fit', async () => {
      const api = newApi();
      const store = new SmallStore();
      const phone = await phoneOfRosana(api, [olderOfEstrela, coverOfEstrela], store);
      store.capacity = 3;

      await phone.markOpened(ANIMAL.mimosa);

      await vi.waitFor(async () => {
        expect(await photosHere()).toEqual([coverOfEstrela, coverOfMimosa, COVER].toSorted());
      });
      expect(api.receivedFiles.slice(0, 3)).toEqual([coverOfMimosa, olderOfMimosa, COVER]);
    });

    it('takes the place of the one before, and not of the cover of an animal', async () => {
      const api = newApi();
      const store = new SmallStore();
      const phone = await phoneOfRosana(api, [coverOfEstrela, BEFORE], store);
      store.capacity = 2;

      await phone.sync();

      await vi.waitFor(async () => {
        expect(await photosHere()).toEqual([coverOfEstrela, COVER].toSorted());
      });
    });

    it('does not take the place of the cover of an animal, and is not asked for again', async () => {
      const api = newApi();
      const store = new SmallStore();
      const phone = await phoneOfRosana(api, [coverOfEstrela], store);
      store.capacity = 1;
      await phone.sync();
      await vi.waitUntil(() => api.receivedFiles.includes(COVER));
      await aWhile();

      await phone.sync();

      await aWhile();
      expect(await photosHere()).toEqual([coverOfEstrela]);
      expect(timesReceived(api, COVER)).toBe(1);
    });

    it('does not give its place to the cover of an animal', async () => {
      const api = newApi({ ...herd, farmCoverId: BEFORE });
      const store = new SmallStore();
      const phone = await phoneOfRosana(api, [BEFORE], store);
      store.capacity = 1;

      await phone.sync();

      await vi.waitUntil(() => api.receivedFiles.length === 1);
      await aWhile();
      expect(await photosHere()).toEqual([BEFORE]);
    });

    it.each([
      { received: [BEFORE], left: [COVER] },
      { received: [coverOfEstrela], left: [coverOfEstrela] },
    ])(
      'is asked for on a phone full of covers only to replace the one before: $received',
      async ({ received, left }) => {
        const api = newApi({ ...herd, farmCoverId: BEFORE });
        // Without the one before, the farm had none.
        if (!received.includes(BEFORE)) api.farm = { ...api.farm, farmCoverId: null };
        const store = new SmallStore();
        const phone = await phoneOfRosana(api, received, store);
        store.capacity = 1;
        await phone.sync();
        await vi.waitUntil(() => api.receivedFiles.length === 1);
        await aWhile();
        await api.confirmFarmCover('token', COVER);

        await phone.sync();

        await aWhile();
        expect(await photosHere()).toEqual(left);
        expect(api.askedPhotos.flat().includes(COVER)).toBe(left.includes(COVER));
      },
    );

    it('is not asked for on a phone full of covers while only a new one waits', async () => {
      const api = newApi({ ...herd, farmCoverId: BEFORE });
      const store = new SmallStore();
      const phone = await phoneOfRosana(api, [coverOfEstrela], store);
      await store.addFarmCover(MINE, photoFiles('mine'), aSession());
      api.confirmProblems.set(MINE, 'failed');
      store.capacity = 2;
      await phone.sync();
      await vi.waitUntil(() => api.receivedFiles.length === 1);
      await aWhile();
      await api.confirmFarmCover('token', COVER);

      await phone.sync();

      await aWhile();
      expect(await photosHere()).toEqual([coverOfEstrela, MINE].toSorted());
      expect(api.askedPhotos.flat()).not.toContain(COVER);
    });

    it('leaves after the photos of the animals to save a record', async () => {
      const api = newApi({ ...herd, farmCoverId: BEFORE });
      api.problem = 'unreachable';
      const store = new SmallStore();
      const phone = await phoneOfRosana(api, [BEFORE, coverOfEstrela], store);
      store.capacity = 1;

      const problem = await phone.record([noteOf('Mancando')]);

      expect(problem).toBeNull();
      expect(await photosHere()).toEqual([BEFORE]);
    });

    it('leaves when there is nothing else, and comes again later', async () => {
      const api = newApi({ ...herd, farmCoverId: BEFORE });
      api.problem = 'unreachable';
      const store = new SmallStore();
      const phone = await phoneOfRosana(api, [BEFORE], store);
      store.capacity = 0;
      const problem = await phone.record([noteOf('Mancando')]);
      const left = await photosHere();
      store.capacity = Infinity;
      api.problem = null;

      await phone.sync();

      expect({ problem, left }).toEqual({ problem: null, left: [] });
      await vi.waitFor(async () => {
        expect(await photosHere()).toContain(BEFORE);
      });
    });

    it('never leaves while it waits', async () => {
      vi.spyOn(logger, 'error').mockImplementation(() => undefined);
      const api = newApi({ ...herd, farmCoverId: BEFORE });
      api.problem = 'unreachable';
      const store = new SmallStore();
      const phone = await phoneOfRosana(api, [BEFORE], store);
      await store.addFarmCover(MINE, photoFiles('mine'), aSession());
      store.capacity = 0;

      const problem = await phone.record([noteOf('Mancando')]);

      expect(problem).toBe('NOT_SAVED');
      expect(await photosHere()).toEqual([MINE]);
      expect(await (await store.readPhotoFile(MINE))?.text()).toBe('full mine');
    });
  });
});
