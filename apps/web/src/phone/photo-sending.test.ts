import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { logger } from '@/lib/logger';
import { sampleHerd } from '@/mock/sample-herd';

import { aPhoto, aSession, aSignIn, noteOf, photoFiles, photoOf } from '../../test/phone-data';
import { withLocks } from '../../test/with-locks';
import { FakeApi } from './api.fake';
import { Phone } from './phone';
import { PhoneStore } from './phone-store';

const now = () => new Date('2026-12-14T15:00:00.000Z');
const herd = sampleHerd('2026-12-14');
/** Ids as the app makes them, from the oldest to the latest. */
const [A = '', B = '', C = '', D = ''] = [1, 2, 3, 4].map(
  (n) => `019b0000-0000-7000-8000-00000000000${String(n)}`,
);
const newApi = () => new FakeApi(herd, aSignIn());

/** The phone of Rosana, open, with the farm and these photos still to send. */
async function phoneWith(api: FakeApi, photoIds: readonly string[] = []): Promise<Phone> {
  const store = new PhoneStore();
  await store.signIn(aSession());
  await store.receive(herd, await store.load());
  for (const id of photoIds) {
    await store.add([aPhoto(id)], aSession(), new Map([[id, photoFiles(id)]]));
  }
  return openPhone(api, store);
}

async function openPhone(api: FakeApi, store = new PhoneStore()): Promise<Phone> {
  const phone = new Phone(store, api, now);
  await phone.open();
  return phone;
}

const photosIn = async () => (await new PhoneStore().load()).photos;
const waiting = async () =>
  (await photosIn()).filter(({ state }) => state === 'waiting').map(({ id }) => id);
const uploadedIn = ({ farm }: FakeApi) =>
  farm.photos.filter(({ uploadedAt }) => uploadedAt !== null).map(({ id }) => id);
/** Time for a round of photos that should do nothing. */
const aWhile = () => new Promise((resolve) => setTimeout(resolve, 50));

describe('Phone, sending photos', () => {
  beforeEach(() => {
    globalThis.indexedDB = new IDBFactory();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('sends the photos after their records, the oldest first, and keeps them', async () => {
    const api = newApi();
    const phone = await phoneWith(api, [A, B, C]);

    await phone.sync();

    await vi.waitFor(() => {
      expect(uploadedIn(api)).toEqual([A, B, C]);
    });
    expect(api.sentFiles).toEqual([A, B, C]);
    expect(await api.files.get(A)?.text()).toBe(`full ${A}`);
    await vi.waitFor(async () => {
      expect((await photosIn()).map(({ state }) => state)).toEqual(['sent', 'sent', 'sent']);
    });
  });

  it('does not hold a record made while a photo goes', async () => {
    const api = newApi();
    const slow = Promise.withResolvers<undefined>();
    api.duringFile = () => slow.promise;
    const phone = await phoneWith(api, [A]);
    await phone.sync();
    await vi.waitUntil(() => api.sentFiles.length === 1);

    await phone.record([noteOf('Mancando')]);

    await vi.waitFor(() => {
      expect(api.farm.notes.at(-1)?.body).toBe('Mancando');
    });
    expect(uploadedIn(api)).toEqual([]);
    slow.resolve(undefined);
  });

  it('still sends a slow photo after a record made in the meantime', async () => {
    const api = newApi();
    const slow = Promise.withResolvers<undefined>();
    api.duringFile = () => slow.promise;
    const phone = await phoneWith(api, [A]);
    await phone.sync();
    await vi.waitUntil(() => api.sentFiles.length === 1);
    await phone.record([noteOf('Mancando')]);

    slow.resolve(undefined);

    await vi.waitFor(() => {
      expect(uploadedIn(api)).toEqual([A]);
    });
  });

  it('still sends the others when the phone cannot read one', async () => {
    const log = vi.spyOn(logger, 'error').mockImplementation(() => undefined);
    class UnreadableStore extends PhoneStore {
      override readPhotoFile(photoId: string): Promise<Blob | null> {
        if (photoId === A) return Promise.reject(new DOMException('Broken', 'UnknownError'));
        return super.readPhotoFile(photoId);
      }
    }
    const api = newApi();
    await phoneWith(api, [A, B]);
    const phone = await openPhone(api, new UnreadableStore());

    await phone.sync();

    await vi.waitFor(async () => {
      expect(await waiting()).toEqual([A]);
    });
    expect(uploadedIn(api)).toEqual([B]);
    expect(log).toHaveBeenCalledOnce();
  });

  it('still sends the others when a full phone cannot mark one', async () => {
    vi.spyOn(logger, 'error').mockImplementation(() => undefined);
    class FullStore extends PhoneStore {
      override markSent(): Promise<void> {
        return Promise.reject(new DOMException('No space left', 'QuotaExceededError'));
      }
    }
    const api = newApi();
    await phoneWith(api, [A, B]);
    const phone = await openPhone(api, new FullStore());

    await phone.sync();

    await vi.waitFor(() => {
      expect(uploadedIn(api)).toEqual([A, B]);
    });
    expect(await waiting()).toEqual([A, B]);
  });

  it('counts a photo that the server already has as sent', async () => {
    const api = newApi();
    const phone = await phoneWith(api, [A]);
    await api.push(
      'token',
      (await new PhoneStore().load()).queue.map((entry) => entry.operation),
    );
    api.files.set(A, new Blob());
    await api.confirmPhoto('token', A);

    await phone.sync();

    await vi.waitFor(async () => {
      expect(await waiting()).toEqual([]);
    });
    expect(api.sentFiles).toEqual([]);
  });

  it('sends the file again when the server says that it did not arrive', async () => {
    const api = newApi();
    api.confirmProblems.set(A, 'conflict');
    const phone = await phoneWith(api, [A]);
    await phone.sync();
    await vi.waitUntil(() => api.sentFiles.length === 1);
    await aWhile();
    api.confirmProblems.clear();

    await phone.sync();

    await vi.waitFor(async () => {
      expect(await waiting()).toEqual([]);
    });
    expect(api.sentFiles).toEqual([A, A]);
  });

  it('undoes a photo that the server refuses for good, without a notice', async () => {
    const log = vi.spyOn(logger, 'error').mockImplementation(() => undefined);
    const api = newApi();
    api.confirmProblems.set(A, 'refused');
    const phone = await phoneWith(api, [A, B]);

    await phone.sync();

    await vi.waitFor(() => {
      expect(uploadedIn(api)).toEqual([B]);
      expect(api.farm.photos.some(({ id }) => id === A)).toBe(false);
    });
    await vi.waitFor(async () => {
      expect((await photosIn()).map(({ id }) => id)).toEqual([B]);
    });
    expect(phone.getSnapshot().notices).toEqual([]);
    expect(log).toHaveBeenCalledOnce();
  });

  it('still sends the others when the server fails with one', async () => {
    const api = newApi();
    api.confirmProblems.set(A, 'failed');
    const phone = await phoneWith(api, [A, B, C]);

    await phone.sync();

    await vi.waitFor(() => {
      expect(uploadedIn(api)).toEqual([B, C]);
    });
    expect(await waiting()).toContain(A);
  });

  it('still sends the others when one file does not go', async () => {
    const api = newApi();
    api.lostFiles.add(A).add(C);
    const phone = await phoneWith(api, [A, B, C, D]);

    await phone.sync();

    await vi.waitFor(() => {
      expect(uploadedIn(api)).toEqual([B, D]);
    });
  });

  it.each(['unreachable', 'failed'] as const)(
    'stops after two failures of the storage in a row: %s',
    async (reason) => {
      const api = newApi();
      api.storageProblem = reason;
      const phone = await phoneWith(api, [A, B, C]);

      await phone.sync();

      await vi.waitUntil(() => api.sentFiles.length === 2);
      await aWhile();
      expect(api.sentFiles).toEqual([A, B]);
      expect(await waiting()).toEqual([A, B, C]);
    },
  );

  it('stops at once when the server cannot be reached', async () => {
    const api = newApi();
    api.confirmProblems.set(A, 'unreachable');
    const phone = await phoneWith(api, [A, B]);

    await phone.sync();

    await vi.waitUntil(() => api.sentFiles.length === 1);
    await aWhile();
    expect(api.sentFiles).toEqual([A]);
    expect(await waiting()).toEqual([A, B]);
  });

  it('keeps the photos when the session ends, and sends them after entering again', async () => {
    const api = newApi();
    api.confirmProblems.set(A, 'unauthenticated');
    api.invitations.set('ROSANA', aSignIn({ token: 'new' }));
    const phone = await phoneWith(api, [A]);
    await phone.sync();
    await vi.waitUntil(() => phone.getSnapshot().sending.status === 'signed-out');
    api.confirmProblems.clear();

    await phone.signIn({ code: 'ROSANA' });

    await vi.waitFor(() => {
      expect(uploadedIn(api)).toEqual([A]);
    });
  });

  it('does not try a photo whose record still waits', async () => {
    const api = newApi();
    const phone = await phoneWith(api, [A]);
    api.failsAt = (await new PhoneStore().load()).queue[0]?.operation.id ?? null;

    await phone.sync();

    await aWhile();
    expect(api.sentFiles).toEqual([]);
    expect(await waiting()).toEqual([A]);
  });

  it('does not send a photo deleted before it went', async () => {
    const api = newApi();
    api.problem = 'unreachable';
    const phone = await phoneWith(api);
    await phone.record([photoOf(A)], new Map([[A, photoFiles()]]));
    await phone.record([{ type: 'voidRecord', data: { recordType: 'photo', recordId: A } }]);
    await phone.sync();
    api.problem = null;

    await phone.sync();

    await aWhile();
    expect(api.sentFiles).toEqual([]);
    expect(api.farm.photos.some(({ id }) => id === A)).toBe(false);
  });

  it('does not send a photo that someone else already deleted', async () => {
    const api = newApi();
    api.storageProblem = 'unreachable';
    const phone = await phoneWith(api, [A]);
    await phone.sync();
    await vi.waitUntil(() => api.sentFiles.length === 1);
    api.farm = { ...api.farm, photos: herd.photos };
    api.storageProblem = null;

    await phone.sync();

    await vi.waitFor(async () => {
      expect(await photosIn()).toEqual([]);
    });
    expect(api.sentFiles).toHaveLength(1);
  });

  it('sends each photo once with the app open in two tabs', async () => {
    withLocks();
    const api = newApi();
    const one = await phoneWith(api, [A, B]);
    const other = await openPhone(api);

    await Promise.all([one.sync(), other.sync()]);

    await vi.waitFor(async () => {
      expect(await waiting()).toEqual([]);
    });
    await aWhile();
    expect(api.sentFiles).toEqual([A, B]);
  });

  it('tries later when the phone itself fails', async () => {
    const log = vi.spyOn(logger, 'error').mockImplementation(() => undefined);
    const store = new PhoneStore();
    const api = newApi();
    await phoneWith(api, [A]);
    const phone = await openPhone(api, store);
    vi.spyOn(store, 'markSent').mockRejectedValueOnce(new DOMException('Broken', 'UnknownError'));
    await phone.sync();
    await vi.waitUntil(() => log.mock.calls.length === 1);

    await phone.sync();

    await vi.waitFor(async () => {
      expect(await waiting()).toEqual([]);
    });
    expect(api.sentFiles).toEqual([A]);
  });
});
