import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { sampleHerd } from '@/mock/sample-herd';
import { ANIMAL } from '@/mock/sample-ids';

import { aNote, aSession, aSignIn, noteOf, photoFiles, photoOf } from '../../test/phone-data';
import { FakeApi } from './api.fake';
import { Phone } from './phone';
import { PhoneStore } from './phone-store';

const now = () => new Date('2026-12-14T15:00:00.000Z');
/** The farm of the sample, with every photo already on the server. */
const herd = {
  ...sampleHerd('2026-12-14'),
  photos: sampleHerd('2026-12-14').photos.map((photo) => ({
    ...photo,
    uploadedAt: '2026-12-14T12:00:00.000Z',
  })),
};
const [olderOfEstrela = '', coverOfEstrela = ''] = herd.photos
  .filter(({ animalId }) => animalId === ANIMAL.estrela)
  .map(({ id }) => id);

const full = () => new DOMException('No space left', 'QuotaExceededError');

/** A phone with space for a number of photos: with more, no write is accepted. */
class SmallStore extends PhoneStore {
  capacity = Infinity;

  override async add(...args: Parameters<PhoneStore['add']>): Promise<void> {
    await this.checkSpace(args[2]?.size);
    await super.add(...args);
  }

  override async settle(...args: Parameters<PhoneStore['settle']>): Promise<void> {
    await this.checkSpace();
    await super.settle(...args);
  }

  override async receive(...args: Parameters<PhoneStore['receive']>): Promise<boolean> {
    await this.checkSpace();
    return super.receive(...args);
  }

  private async checkSpace(photoCount = 0): Promise<void> {
    if ((await this.load()).photos.length + photoCount > this.capacity) throw full();
  }
}

/** With 3 MB in each photo, making room removes two; with 5 MB, one. */
const largeFiles = (megabytes: number) => ({
  full: new Blob([new Uint8Array(megabytes * 1024 * 1024)], { type: 'image/jpeg' }),
  small: new Blob(['small'], { type: 'image/jpeg' }),
});

/** The phone of Rosana, without internet, with the farm and these photos already received. */
async function phoneOfRosana(
  received: readonly string[] = [],
  store = new SmallStore(),
  megabytes = 3,
) {
  await store.signIn(aSession());
  await store.receive(herd, await store.load());
  for (const id of received) await store.keepReceived(id, largeFiles(megabytes), aSession());
  const api = new FakeApi(herd, aSignIn());
  api.problem = 'unreachable';
  const phone = new Phone(store, api, now);
  await phone.open();
  return { phone, store, api };
}

const photoIds = async () => (await new PhoneStore().load()).photos.map(({ id }) => id);

describe('Phone, with photos', () => {
  beforeEach(() => {
    globalThis.indexedDB = new IDBFactory();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('shows a photo at once, without internet', async () => {
    const { phone } = await phoneOfRosana();

    const problem = await phone.record([photoOf('photo')], new Map([['photo', photoFiles()]]));

    expect(problem).toBeNull();
    expect(phone.getSnapshot().photosHere.small.has('photo')).toBe(true);
    expect(await (await phone.readPhoto('photo'))?.text()).toBe('full cow');
  });

  it('still has the photo after it is closed and opened again', async () => {
    const { phone, api } = await phoneOfRosana();
    await phone.record([photoOf('photo')], new Map([['photo', photoFiles()]]));
    const reopened = new Phone(new PhoneStore(), api, now);

    await reopened.open();

    expect(reopened.getSnapshot().photosHere.small.has('photo')).toBe(true);
  });

  it('keeps the same addresses while the photos are the same', async () => {
    const { phone } = await phoneOfRosana([coverOfEstrela]);
    const before = phone.getSnapshot().photosHere.small;

    await phone.record([noteOf('Mancando')]);

    expect(phone.getSnapshot().photosHere.small).toBe(before);
  });

  it('releases the address of a photo that was deleted', async () => {
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:small');
    const release = vi.spyOn(URL, 'revokeObjectURL');
    const { phone } = await phoneOfRosana([coverOfEstrela]);

    await phone.record([
      { type: 'voidRecord', data: { recordType: 'photo', recordId: coverOfEstrela } },
    ]);

    expect(release).toHaveBeenCalledExactlyOnceWith('blob:small');
    expect(phone.getSnapshot().photosHere.small.size).toBe(0);
  });

  it('keeps the name of the animal with a deleted photo', async () => {
    const { phone } = await phoneOfRosana();

    await phone.record([
      { type: 'voidRecord', data: { recordType: 'photo', recordId: coverOfEstrela } },
    ]);

    expect((await new PhoneStore().load()).queue).toMatchObject([{ animal: 'Estrela' }]);
  });

  it('shows the records even when the photos cannot be read', async () => {
    class BrokenStore extends SmallStore {
      override readSmallPhotos(): Promise<never> {
        return Promise.reject(new DOMException('Broken', 'UnknownError'));
      }
      override readPhotoFile(): Promise<never> {
        return Promise.reject(new DOMException('Broken', 'UnknownError'));
      }
    }

    const { phone } = await phoneOfRosana([coverOfEstrela], new BrokenStore());

    expect(phone.getSnapshot().herd).toEqual(herd);
    expect(await phone.readPhoto(coverOfEstrela)).toBeNull();
  });

  it('never shows an older reading of the phone after a newer one', async () => {
    const { phone, store } = await phoneOfRosana();
    const { promise, resolve } = Promise.withResolvers<undefined>();
    vi.spyOn(store, 'load').mockImplementationOnce(async () => {
      const data = await new PhoneStore().load();
      await promise;
      return data;
    });
    const slow = phone.dismiss(1);
    const recording = phone.record([noteOf('Mancando')]);

    resolve(undefined);
    await Promise.all([slow, recording]);

    expect(phone.getSnapshot().herd?.notes.at(-1)?.body).toBe('Mancando');
  });

  describe('when it is full', () => {
    it('removes a photo that is not a cover to save a new one', async () => {
      const received = [olderOfEstrela, coverOfEstrela];
      const { phone, store } = await phoneOfRosana(received, new SmallStore(), 5);
      store.capacity = 2;

      const problem = await phone.record([photoOf('new')], new Map([['new', photoFiles()]]));

      expect(problem).toBeNull();
      expect((await photoIds()).toSorted()).toEqual([coverOfEstrela, 'new'].toSorted());
    });

    it('takes a photo chosen on this phone as a cover already', async () => {
      const received = [olderOfEstrela, coverOfEstrela];
      const { phone, store } = await phoneOfRosana(received, new SmallStore(), 5);
      await phone.record([
        { type: 'setCoverPhoto', data: { animalId: ANIMAL.estrela, photoId: olderOfEstrela } },
      ]);
      store.capacity = 1;

      await phone.record([noteOf('Mancando')]);

      expect(await photoIds()).toEqual([olderOfEstrela]);
    });

    it('removes covers when nothing else is left', async () => {
      const { phone, store } = await phoneOfRosana([olderOfEstrela, coverOfEstrela]);
      store.capacity = 1;

      const problem = await phone.record([photoOf('new')], new Map([['new', photoFiles()]]));

      expect(problem).toBeNull();
      expect(await photoIds()).toEqual(['new']);
    });

    it('saves nothing when the photo still does not fit', async () => {
      const { phone, store } = await phoneOfRosana([coverOfEstrela]);
      store.capacity = 0;

      const problem = await phone.record(
        [noteOf('Mancando'), photoOf('new')],
        new Map([['new', photoFiles()]]),
      );

      expect(problem).toBe('NO_SPACE_FOR_PHOTO');
      expect((await new PhoneStore().load()).queue).toEqual([]);
      expect(phone.getSnapshot().herd).toEqual(herd);
    });

    it('never removes a photo that waits', async () => {
      const { phone, store } = await phoneOfRosana();
      await phone.record([photoOf('waiting')], new Map([['waiting', photoFiles()]]));
      store.capacity = 1;

      const problem = await phone.record([photoOf('new')], new Map([['new', photoFiles()]]));

      expect(problem).toBe('NO_SPACE_FOR_PHOTO');
      expect(await photoIds()).toEqual(['waiting']);
    });

    it('makes room for a record without a photo', async () => {
      const { phone, store } = await phoneOfRosana([coverOfEstrela]);
      store.capacity = 0;

      const problem = await phone.record([noteOf('Mancando')]);

      expect(problem).toBeNull();
      expect(phone.getSnapshot().sending.count).toBe(1);
    });

    it('says that a record without a photo was not saved', async () => {
      const { phone, store } = await phoneOfRosana();
      vi.spyOn(store, 'add').mockRejectedValue(full());

      const problem = await phone.record([noteOf('Mancando')]);

      expect(problem).toBe('NOT_SAVED');
    });

    it('still sends the records and receives the farm, with nobody recording', async () => {
      const store = new SmallStore();
      await store.signIn(aSession());
      await store.add([aNote('Mancando')], aSession());
      const { phone, api } = await phoneOfRosana([olderOfEstrela, coverOfEstrela], store);
      api.problem = null;
      store.capacity = 0;

      await phone.sync();

      expect(phone.getSnapshot().sending).toEqual({ status: 'sent', count: 0, photoCount: 0 });
      expect((await new PhoneStore().load()).queue).toEqual([]);
      expect(phone.getSnapshot().herd?.notes.at(-1)?.body).toBe('Mancando');
    });
  });
});
