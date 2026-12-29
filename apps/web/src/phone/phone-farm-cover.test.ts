import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { logger } from '@/lib/logger';
import { sampleHerd } from '@/mock/sample-herd';

import { aSession, aSignIn, photoFiles } from '../../test/phone-data';
import { FakeApi } from './api.fake';
import { Phone } from './phone';
import { PhoneStore } from './phone-store';

const now = () => new Date('2026-12-14T15:00:00.000Z');
const [BEFORE = '', A = '', B = ''] = [1, 2, 3].map(
  (n) => `019b0000-0000-7000-8000-00000000000${String(n)}`,
);
const herd = { ...sampleHerd('2026-12-14'), farmCoverId: BEFORE };
const JUNIOR = aSignIn({ token: 'other', person: { id: 'junior', name: 'Junior' } });

/** The phone of Rosana, without internet, with the photo that the farm has. */
async function phoneOfRosana(store = new PhoneStore()) {
  await store.signIn(aSession());
  await store.receive(herd, await store.load());
  await store.keepReceived(BEFORE, photoFiles('before'), aSession());
  const api = new FakeApi(herd, aSignIn());
  api.files.set(BEFORE, photoFiles('before').full);
  api.problem = 'unreachable';
  const phone = new Phone(store, api, now);
  await phone.open();
  return { phone, api };
}

const saved = () => new PhoneStore().load();

describe('Phone, with a new photo of the farm', () => {
  beforeEach(() => {
    globalThis.indexedDB = new IDBFactory();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('has none until one is chosen or received', async () => {
    const store = new PhoneStore();
    await store.signIn(aSession());
    await store.receive(sampleHerd('2026-12-14'), await store.load());
    const phone = new Phone(store, new FakeApi(herd, aSignIn()), now);

    await phone.open();

    expect(phone.getSnapshot().photosHere.farmCoverId).toBeNull();
  });

  it('shows the one received', async () => {
    const { phone } = await phoneOfRosana();

    const { photosHere } = phone.getSnapshot();

    expect(photosHere.farmCoverId).toBe(BEFORE);
    expect(photosHere.small.has(BEFORE)).toBe(true);
  });

  it('shows the new one at once, without internet', async () => {
    const { phone } = await phoneOfRosana();

    const problem = await phone.setFarmCover(A, photoFiles('new'));

    expect(problem).toBeNull();
    expect(phone.getSnapshot().photosHere.farmCoverId).toBe(A);
    expect(phone.getSnapshot().photosHere.small.has(A)).toBe(true);
    expect(await (await phone.readPhoto(A))?.text()).toBe('full new');
  });

  it('counts it as one photo and no record', async () => {
    const { phone } = await phoneOfRosana();

    await phone.setFarmCover(A, photoFiles());

    expect(phone.getSnapshot().sending).toMatchObject({ count: 0, photoCount: 1 });
  });

  it('still shows it after the app is closed and opened again', async () => {
    const { phone, api } = await phoneOfRosana();
    await phone.setFarmCover(A, photoFiles());
    const reopened = new Phone(new PhoneStore(), api, now);

    await reopened.open();

    expect(reopened.getSnapshot().photosHere.farmCoverId).toBe(A);
    expect(reopened.getSnapshot().photosHere.small.has(A)).toBe(true);
  });

  it('counts and sends only the newest', async () => {
    const { phone, api } = await phoneOfRosana();
    await phone.setFarmCover(A, photoFiles());
    await phone.setFarmCover(B, photoFiles());
    const { photoCount } = phone.getSnapshot().sending;
    api.problem = null;

    await phone.sync();

    await vi.waitFor(() => {
      expect(phone.getSnapshot().sending).toEqual({ status: 'sent', count: 0, photoCount: 0 });
    });
    expect(photoCount).toBe(1);
    expect(api.sentFiles).toEqual([B]);
    expect(phone.getSnapshot().photosHere.farmCoverId).toBe(B);
  });

  it('is sent without another tap when there is internet', async () => {
    const { phone, api } = await phoneOfRosana();
    api.problem = null;

    await phone.setFarmCover(A, photoFiles());

    await vi.waitFor(() => {
      expect(api.farm.farmCoverId).toBe(A);
    });
  });

  it('changes nothing when it does not fit', async () => {
    vi.spyOn(logger, 'error').mockImplementation(() => undefined);
    class FullStore extends PhoneStore {
      override addFarmCover(): Promise<never> {
        return Promise.reject(new DOMException('No space left', 'QuotaExceededError'));
      }
      /** Nothing here can leave. */
      override makeRoom(): Promise<boolean> {
        return Promise.resolve(false);
      }
    }
    const { phone } = await phoneOfRosana(new FullStore());
    const before = await saved();

    const problem = await phone.setFarmCover(A, photoFiles());

    expect(problem).toBe('NO_SPACE_FOR_PHOTO');
    expect(await saved()).toEqual(before);
    expect(phone.getSnapshot().photosHere.farmCoverId).toBe(BEFORE);
  });

  it('says that it was not saved when the phone fails', async () => {
    vi.spyOn(logger, 'error').mockImplementation(() => undefined);
    class BrokenStore extends PhoneStore {
      override addFarmCover(): Promise<never> {
        return Promise.reject(new DOMException('Broken', 'UnknownError'));
      }
    }
    const { phone } = await phoneOfRosana(new BrokenStore());

    const problem = await phone.setFarmCover(A, photoFiles());

    expect(problem).toBe('NOT_SAVED');
    expect(phone.getSnapshot().photosHere.farmCoverId).toBe(BEFORE);
  });

  it('saves nothing for who left the phone in another tab', async () => {
    vi.spyOn(logger, 'error').mockImplementation(() => undefined);
    const { phone } = await phoneOfRosana();
    await new PhoneStore().signIn(JUNIOR);

    const problem = await phone.setFarmCover(A, photoFiles());

    expect(problem).toBe('NOT_SAVED');
    expect((await saved()).photos).toEqual([]);
  });

  it('refuses someone else while it waits', async () => {
    const { phone, api } = await phoneOfRosana();
    await phone.setFarmCover(A, photoFiles());
    api.sessions.clear();
    api.problem = null;
    api.invitations.set('JUNIOR', JUNIOR);
    await phone.sync();

    const problem = await phone.signIn({ code: 'JUNIOR' });

    expect(problem).toEqual({ reason: 'someone-else', owner: 'Rosana', count: 0, photoCount: 1 });
    expect(phone.getSnapshot().photosHere.farmCoverId).toBe(A);
  });
});
