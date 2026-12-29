import { IDBFactory } from 'fake-indexeddb';
import { openDB } from 'idb';
import { beforeEach, describe, expect, it } from 'vitest';

import { sampleHerd } from '@/mock/sample-herd';

import { aNote, aPhoto, aSession, photoFiles } from '../../test/phone-data';
import { type NewEntry, PhoneStore } from './phone-store';

const herd = sampleHerd('2026-12-14');
/** Photos that the farm has. */
const [A = '', B = '', C = ''] = herd.photos.map(({ id }) => id);
const JUNIOR = aSession({ person: { id: 'junior', name: 'Junior' } });

/** A phone where Rosana already entered. */
async function phoneOfRosana(): Promise<PhoneStore> {
  const store = new PhoneStore();
  await store.signIn(aSession());
  return store;
}

/** The phone of Rosana, with the farm and these photos of it. */
async function phoneWithReceived(photoIds: readonly string[]): Promise<PhoneStore> {
  const store = await phoneOfRosana();
  await store.receive(herd, await store.load());
  for (const id of photoIds) await store.keepReceived(id, photoFiles(), aSession());
  return store;
}

const deletionOf = (photoId: string): NewEntry => ({
  animal: 'Mimosa',
  operation: {
    id: 'deletion',
    registeredAt: '2026-12-14T12:00:00.000Z',
    type: 'voidRecord',
    data: { recordType: 'photo', recordId: photoId },
  },
});

/** What is on the disk: another store reads it, as the app does when it opens again. */
const saved = () => new PhoneStore().load();
const fileOf = async (photoId: string) =>
  (await new PhoneStore().readPhotoFile(photoId))?.text() ?? null;
const smallIds = async () => [...(await new PhoneStore().readSmallPhotos()).keys()];

describe('PhoneStore, with photos', () => {
  beforeEach(() => {
    globalThis.indexedDB = new IDBFactory();
  });

  it('keeps a photo with its record', async () => {
    const store = await phoneOfRosana();
    const entry = aPhoto('photo');

    await store.add([entry], aSession(), new Map([['photo', photoFiles()]]));

    const { queue, photos } = await saved();
    expect(queue).toMatchObject([entry]);
    expect(photos).toEqual([{ id: 'photo', state: 'waiting', size: 17 }]);
  });

  it('gives back the images as they were', async () => {
    const store = await phoneOfRosana();
    await store.add([aPhoto('photo')], aSession(), new Map([['photo', photoFiles()]]));

    const full = await new PhoneStore().readPhotoFile('photo');
    const small = await new PhoneStore().readSmallPhotos();

    expect(await full?.text()).toBe('full cow');
    expect(full?.type).toBe('image/jpeg');
    expect(await small.get('photo')?.text()).toBe('small cow');
  });

  it('has nothing to give for a photo that is not here', async () => {
    const store = await phoneOfRosana();

    const file = await store.readPhotoFile('nowhere');

    expect(file).toBeNull();
  });

  it('saves neither the photo nor its record when one cannot be written', async () => {
    const store = await phoneOfRosana();
    const unwritable = { ...aNote('x'), animal: (() => 'Mimosa') as unknown as string };
    const photos = new Map([['photo', photoFiles()]]);

    const adding = store.add([aPhoto('photo'), unwritable], aSession(), photos);

    await expect(adding).rejects.toThrow();
    expect(await saved()).toMatchObject({ queue: [], photos: [] });
    expect(await fileOf('photo')).toBeNull();
  });

  it('keeps another person out while a photo waits, even with every record sent', async () => {
    const store = await phoneOfRosana();
    await store.add([aPhoto('photo')], aSession(), new Map([['photo', photoFiles()]]));
    await store.settle([{ seq: 1, isApplied: true, notices: [] }]);

    const isIn = await store.signIn(JUNIOR);

    expect(isIn).toBe(false);
    expect(await fileOf('photo')).toBe('full cow');
  });

  describe('that are gone', () => {
    it.each(['waiting', 'sent'])(
      'removes the files of a %s photo when it is deleted',
      async (state) => {
        const store = await phoneOfRosana();
        await store.add([aPhoto('photo')], aSession(), new Map([['photo', photoFiles()]]));
        if (state === 'sent') await store.markSent('photo');

        await store.add([deletionOf('photo')], aSession());

        expect((await saved()).photos).toEqual([]);
        expect(await fileOf('photo')).toBeNull();
        expect(await smallIds()).toEqual([]);
      },
    );

    it('removes a photo whose record was refused, and only that one', async () => {
      const store = await phoneOfRosana();
      const files = new Map([
        ['good', photoFiles()],
        ['refused', photoFiles()],
      ]);
      await store.add([aPhoto('good'), aPhoto('refused')], aSession(), files);

      await store.settle([
        { seq: 1, isApplied: true, notices: [] },
        { seq: 2, isApplied: false, notices: [] },
      ]);

      expect(await smallIds()).toEqual(['good']);
    });

    it('removes a photo that someone else deleted', async () => {
      const store = await phoneWithReceived([A]);

      await store.receive({ ...herd, photos: herd.photos.slice(1) }, await store.load());

      expect(await smallIds()).toEqual([]);
    });

    it('removes a photo that waits when its record was deleted by someone else', async () => {
      const store = await phoneOfRosana();
      await store.add([aPhoto('photo')], aSession(), new Map([['photo', photoFiles()]]));
      await store.settle([{ seq: 1, isApplied: true, notices: [] }]);

      await store.receive(herd, await store.load());

      expect((await saved()).photos).toEqual([]);
      expect(await fileOf('photo')).toBeNull();
    });

    it('keeps a photo of the farm', async () => {
      const store = await phoneWithReceived([A]);

      await store.receive(herd, await store.load());

      expect(await smallIds()).toEqual([A]);
    });

    it('keeps a photo whose record is not in the farm yet', async () => {
      const store = await phoneOfRosana();
      await store.add([aPhoto('waiting')], aSession(), new Map([['waiting', photoFiles()]]));

      await store.receive(herd, await store.load());

      expect(await smallIds()).toEqual(['waiting']);
    });

    it('keeps a photo recorded or accepted after the farm was asked for', async () => {
      const store = await phoneOfRosana();
      await store.add([aPhoto('accepted')], aSession(), new Map([['accepted', photoFiles()]]));
      const asked = await store.load();
      await store.settle([{ seq: 1, isApplied: true, notices: [] }]);
      await store.add([aPhoto('new')], aSession(), new Map([['new', photoFiles()]]));

      await store.receive(herd, asked);

      expect(await smallIds()).toEqual(['accepted', 'new']);
    });
  });

  it('marks a photo as sent', async () => {
    const store = await phoneOfRosana();
    await store.add([aPhoto('photo')], aSession(), new Map([['photo', photoFiles()]]));

    await store.markSent('photo');

    expect((await saved()).photos).toMatchObject([{ id: 'photo', state: 'sent' }]);
  });

  it('does not bring back a photo that was deleted while it was sent', async () => {
    const store = await phoneOfRosana();
    await store.add([aPhoto('photo')], aSession(), new Map([['photo', photoFiles()]]));
    await store.add([deletionOf('photo')], aSession());

    await store.markSent('photo');

    expect((await saved()).photos).toEqual([]);
  });

  it('keeps a photo of the family as already sent', async () => {
    const store = await phoneWithReceived([]);

    await store.keepReceived(A, photoFiles(), aSession());

    expect((await saved()).photos).toMatchObject([{ id: A, state: 'sent' }]);
    expect(await fileOf(A)).toBe('full cow');
  });

  it('puts a photo in the place of another', async () => {
    const store = await phoneWithReceived([A]);

    await store.keepReceived(B, photoFiles(), aSession(), A);

    expect((await saved()).photos.map(({ id }) => id)).toEqual([B]);
  });

  it('never puts a photo in the place of one that waits', async () => {
    const store = await phoneWithReceived([]);
    const mine = '019b0000-0000-7000-8000-000000000001';
    await store.add([aPhoto(mine)], aSession(), new Map([[mine, photoFiles('mine')]]));

    await store.keepReceived(B, photoFiles(), aSession(), mine);

    expect(await fileOf(mine)).toBe('full mine');
  });

  it('does not take a photo that waits as received', async () => {
    const store = await phoneOfRosana();
    await store.add([aPhoto(A)], aSession(), new Map([[A, photoFiles('mine')]]));
    await store.receive(herd, await store.load());

    await store.keepReceived(A, photoFiles('received'), aSession());

    expect((await saved()).photos).toMatchObject([{ id: A, state: 'waiting' }]);
    expect(await fileOf(A)).toBe('full mine');
  });

  it('does not keep a photo that was deleted on this phone while it arrived', async () => {
    const store = await phoneWithReceived([]);
    await store.add([deletionOf(A)], aSession());

    await store.keepReceived(A, photoFiles(), aSession());

    expect(await fileOf(A)).toBeNull();
  });

  it('does not keep a photo that someone else deleted while it arrived', async () => {
    const store = await phoneWithReceived([]);
    await store.receive({ ...herd, photos: herd.photos.slice(1) }, await store.load());

    await store.keepReceived(A, photoFiles(), aSession());

    expect(await fileOf(A)).toBeNull();
  });

  it('reads only the small images that are not known yet', async () => {
    const store = await phoneWithReceived([A, B]);

    const small = await store.readSmallPhotos(new Set([A]));

    expect([...small.keys()]).toEqual([B]);
  });

  it('does not give a photo to who entered in the meantime', async () => {
    const store = await phoneWithReceived([]);
    await new PhoneStore().signIn(JUNIOR);
    await new PhoneStore().receive(herd, await saved());

    await store.keepReceived(A, photoFiles(), aSession());

    expect((await saved()).photos).toEqual([]);
  });

  it('gives an empty phone to another person when every photo was sent', async () => {
    const store = await phoneWithReceived([A]);

    const isIn = await store.signIn(JUNIOR);

    expect(isIn).toBe(true);
    expect((await saved()).photos).toEqual([]);
    expect(await smallIds()).toEqual([]);
    expect(await fileOf(A)).toBeNull();
  });

  describe('makeRoom', () => {
    it('removes in order, and only what is needed', async () => {
      const store = await phoneWithReceived([A, B, C]);

      const hasFreed = await store.makeRoom([C, A, B], 20);

      expect(hasFreed).toBe(true);
      expect(await smallIds()).toEqual([B]);
    });

    it('never removes a photo that waits, even when asked to', async () => {
      const store = await phoneOfRosana();
      await store.add([aPhoto('photo')], aSession(), new Map([['photo', photoFiles()]]));

      const hasFreed = await store.makeRoom(['photo'], 1);

      expect(hasFreed).toBe(false);
      expect(await fileOf('photo')).toBe('full cow');
    });
  });

  it('keeps what a phone without photos had', async () => {
    const before = await openDB('family-herd', 1, {
      upgrade(db) {
        for (const name of ['session', 'herd', 'recent']) db.createObjectStore(name);
        db.createObjectStore('outbox', { keyPath: 'seq', autoIncrement: true });
        db.createObjectStore('notices', { keyPath: 'id', autoIncrement: true });
      },
    });
    const note = aNote('Mancando');
    await before.put('session', aSession(), 'current');
    await before.put('herd', { id: 'receipt', farm: herd }, 'current');
    await before.add('outbox', { ...note, state: 'waiting' });
    await before.add('notices', { ...note, code: 'AFTER_EXIT' });
    before.close();

    const data = await new PhoneStore().load();

    expect(data).toMatchObject({
      session: aSession(),
      herd,
      queue: [note],
      notices: [{ ...note, code: 'AFTER_EXIT' }],
      photos: [],
    });
  });
});
