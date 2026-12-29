import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { logger } from '@/lib/logger';
import { sampleHerd } from '@/mock/sample-herd';

import { aNote, aPhoto, aSession, aSignIn, noteOf, photoFiles } from '../../test/phone-data';
import { withLocks } from '../../test/with-locks';
import { FakeApi } from './api.fake';
import { Phone } from './phone';
import { PhoneStore } from './phone-store';

const now = () => new Date('2026-12-14T15:00:00.000Z');
const herd = sampleHerd('2026-12-14');
/** Ids as the app makes them, from the oldest to the latest. */
const [BEFORE = '', A = '', B = ''] = [1, 2, 3].map(
  (n) => `019b0000-0000-7000-8000-00000000000${String(n)}`,
);

/** A family whose farm already has a photo. */
function newApi(): FakeApi {
  const api = new FakeApi({ ...herd, farmCoverId: BEFORE }, aSignIn());
  api.files.set(BEFORE, photoFiles('before').full);
  return api;
}

/** The store of Rosana, with the photo that the farm has and A, which waits. */
async function storeWithNewCover(api: FakeApi, store = new PhoneStore()): Promise<PhoneStore> {
  await store.signIn(aSession());
  await store.receive(api.farm, await store.load());
  await store.keepReceived(BEFORE, photoFiles('before'), aSession());
  await store.addFarmCover(A, photoFiles('A'), aSession());
  return store;
}

async function openPhone(api: FakeApi, store = new PhoneStore()): Promise<Phone> {
  const phone = new Phone(store, api, now);
  await phone.open();
  return phone;
}

const saved = () => new PhoneStore().load();
const coversIn = async () =>
  (await saved()).photos
    .filter(({ isFarmCover }) => isFarmCover)
    .map(({ id, state }) => `${state} ${id}`);
/** Time for a round of photos that should do nothing. */
const aWhile = () => new Promise((resolve) => setTimeout(resolve, 50));

describe('Phone, sending the photo of the farm', () => {
  beforeEach(() => {
    globalThis.indexedDB = new IDBFactory();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('sends it after the records, and it is the one of the farm', async () => {
    const api = newApi();
    const store = await storeWithNewCover(api);
    await store.add([aNote('Mancando')], aSession());
    const phone = await openPhone(api, store);
    let recordsBefore = 0;
    api.duringFile = () => Promise.resolve((recordsBefore = api.pushes.length));

    await phone.sync();

    await vi.waitFor(async () => {
      expect(await coversIn()).toEqual([`sent ${A}`]);
    });
    expect(recordsBefore).toBe(1);
    expect(api.farm.farmCoverId).toBe(A);
    expect(await api.files.get(A)?.text()).toBe('full A');
    expect(api.pushes.flat().map(({ type }) => type)).toEqual(['registerNote']);
  });

  it('goes together with a photo of an animal', async () => {
    const api = newApi();
    const store = await storeWithNewCover(api);
    await store.add([aPhoto(B)], aSession(), new Map([[B, photoFiles()]]));
    const phone = await openPhone(api, store);

    await phone.sync();

    await vi.waitFor(async () => {
      expect((await saved()).photos.some(({ state }) => state === 'waiting')).toBe(false);
    });
    expect(api.sentFiles).toEqual([A, B]);
    expect(api.farm.farmCoverId).toBe(A);
  });

  it('counts it as sent when only the answer was lost', async () => {
    const api = newApi();
    const phone = await openPhone(api, await storeWithNewCover(api));
    vi.spyOn(api, 'confirmFarmCover').mockImplementationOnce(async (token, photoId) => {
      await api.confirmFarmCover(token, photoId);
      return { ok: false, reason: 'unreachable' };
    });
    await phone.sync();
    await vi.waitUntil(() => api.farm.farmCoverId === A);
    await aWhile();

    await phone.sync();

    await vi.waitFor(async () => {
      expect(await coversIn()).toEqual([`sent ${A}`]);
    });
    expect(api.sentFiles).toEqual([A]);
  });

  it.each(['unreachable', 'failed'] as const)(
    'keeps it waiting when the storage fails: %s',
    async (reason) => {
      const api = newApi();
      api.storageProblem = reason;
      const phone = await openPhone(api, await storeWithNewCover(api));

      await phone.sync();

      await vi.waitUntil(() => api.sentFiles.length === 1);
      await aWhile();
      expect(await coversIn()).toEqual([`sent ${BEFORE}`, `waiting ${A}`]);
      expect(api.farm.farmCoverId).toBe(BEFORE);
      expect(phone.getSnapshot().sending.photoCount).toBe(1);
    },
  );

  it('sends it at the next sync after the storage failed', async () => {
    const api = newApi();
    api.storageProblem = 'failed';
    const phone = await openPhone(api, await storeWithNewCover(api));
    await phone.sync();
    await vi.waitUntil(() => phone.getSnapshot().sending.status === 'failed');
    api.storageProblem = null;

    await phone.sync();

    await vi.waitFor(async () => {
      expect(await coversIn()).toEqual([`sent ${A}`]);
    });
  });

  it('still sends a new one that took its place while its file went', async () => {
    const api = newApi();
    const store = await storeWithNewCover(api);
    api.duringFile = () => store.addFarmCover(B, photoFiles('B'), aSession());
    const phone = await openPhone(api, store);

    await phone.sync();

    await vi.waitFor(async () => {
      expect(await coversIn()).toEqual([`sent ${B}`]);
    });
    expect(api.farm.farmCoverId).toBe(B);
    expect(api.sentFiles).toEqual([A, B]);
  });

  it('is not taken back by a farm that arrives after it was sent', async () => {
    const api = newApi();
    const phone = await openPhone(api, await storeWithNewCover(api));
    const file = Promise.withResolvers<undefined>();
    api.duringFile = () => file.promise;
    await phone.sync();
    await vi.waitUntil(() => api.sentFiles.length === 1);
    api.duringPull = async () => {
      file.resolve(undefined);
      await vi.waitFor(async () => {
        expect(await coversIn()).toEqual([`sent ${A}`]);
      });
    };

    await phone.sync();

    await aWhile();
    expect(await coversIn()).toEqual([`sent ${A}`]);
    expect((await saved()).herd?.farmCoverId).toBe(A);
    expect(api.receivedFiles).not.toContain(BEFORE);
  });

  it('gives its place back when the server refuses it for good', async () => {
    const log = vi.spyOn(logger, 'error').mockImplementation(() => undefined);
    const api = newApi();
    api.confirmProblems.set(A, 'refused');
    const phone = await openPhone(api, await storeWithNewCover(api));

    await phone.sync();

    await vi.waitFor(async () => {
      expect(await coversIn()).toEqual([`sent ${BEFORE}`]);
    });
    await vi.waitFor(() => {
      expect(phone.getSnapshot().sending).toEqual({ status: 'sent', count: 0, photoCount: 0 });
    });
    expect(phone.getSnapshot().photosHere.small.has(A)).toBe(false);
    expect(log).toHaveBeenCalledOnce();
    expect(phone.getSnapshot().notices).toEqual([]);
    expect((await saved()).queue).toEqual([]);
    expect(api.pushes).toEqual([]);
  });

  it('goes once with the app open in two tabs', async () => {
    withLocks();
    const api = newApi();
    const one = await openPhone(api, await storeWithNewCover(api));
    const other = await openPhone(api);

    await Promise.all([one.sync(), other.sync()]);

    await vi.waitFor(async () => {
      expect(await coversIn()).toEqual([`sent ${A}`]);
    });
    await aWhile();
    expect(api.sentFiles).toEqual([A]);
  });

  it('leaves the last one to arrive for the whole family', async () => {
    const api = newApi();
    const phone = await openPhone(api, await storeWithNewCover(api));
    api.files.set(B, photoFiles('B').full);
    await api.confirmFarmCover('token', B);

    await phone.sync();

    await vi.waitFor(async () => {
      expect(await coversIn()).toEqual([`sent ${A}`]);
    });
    expect(api.farm.farmCoverId).toBe(A);
  });

  it('does not hold a record made while it goes', async () => {
    const api = newApi();
    const file = Promise.withResolvers<undefined>();
    api.duringFile = () => file.promise;
    const phone = await openPhone(api, await storeWithNewCover(api));
    await phone.sync();
    await vi.waitUntil(() => api.sentFiles.length === 1);

    await phone.record([noteOf('Mancando')]);

    await vi.waitFor(() => {
      expect(api.farm.notes.at(-1)?.body).toBe('Mancando');
    });
    expect(api.farm.farmCoverId).toBe(BEFORE);
    file.resolve(undefined);
  });
});
