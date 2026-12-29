import { IDBFactory } from 'fake-indexeddb';
import { openDB } from 'idb';
import { beforeEach, describe, expect, it } from 'vitest';

import { sampleHerd } from '@/mock/sample-herd';

import { aNote, aPhoto, aSession, photoFiles } from '../../test/phone-data';
import { PhoneStore } from './phone-store';

const herd = sampleHerd('2026-12-14');
/** Photos of the farm, in the order in which they were chosen. */
const [A = '', B = ''] = [1, 2].map((n) => `019b0000-0000-7000-8000-00000000000${String(n)}`);
const JUNIOR = aSession({ person: { id: 'junior', name: 'Junior' } });

/** The phone of Rosana, with the farm. */
async function phoneOfRosana(): Promise<PhoneStore> {
  const store = new PhoneStore();
  await store.signIn(aSession());
  await store.receive(herd, await store.load());
  return store;
}

/** Files that the disk refuses halfway: the small image goes after the state of the photo. */
const unwritableFiles = () => {
  const small = { arrayBuffer: () => Promise.resolve(() => 'x'), type: 'image/jpeg' };
  return { full: new Blob(['new']), small: small as unknown as Blob };
};

/** What is on the disk: another store reads it, as the app does when it opens again. */
const saved = () => new PhoneStore().load();
const fileOf = async (photoId: string) =>
  (await new PhoneStore().readPhotoFile(photoId))?.text() ?? null;
const smallIds = async () => [...(await new PhoneStore().readSmallPhotos()).keys()];

describe('PhoneStore, with the photo of the farm', () => {
  beforeEach(() => {
    globalThis.indexedDB = new IDBFactory();
  });

  it('keeps the chosen one, without a record', async () => {
    const store = await phoneOfRosana();

    await store.addFarmCover(A, photoFiles('farm'), aSession());

    const { photos, queue } = await saved();
    expect(photos).toEqual([{ id: A, state: 'waiting', size: 19, isFarmCover: true }]);
    expect(queue).toEqual([]);
    expect(await fileOf(A)).toBe('full farm');
    expect(await smallIds()).toEqual([A]);
  });

  it('keeps only the newest of those that wait', async () => {
    const store = await phoneOfRosana();
    await store.addFarmCover(A, photoFiles(), aSession());

    await store.addFarmCover(B, photoFiles(), aSession());

    expect((await saved()).photos).toMatchObject([{ id: B, state: 'waiting' }]);
    expect(await fileOf(A)).toBeNull();
    expect(await smallIds()).toEqual([B]);
  });

  it('keeps the one that waits when the new one cannot be written', async () => {
    const store = await phoneOfRosana();
    await store.addFarmCover(A, photoFiles('only copy'), aSession());

    const adding = store.addFarmCover(B, unwritableFiles(), aSession());

    await expect(adding).rejects.toThrow();
    expect((await saved()).photos).toMatchObject([{ id: A, state: 'waiting' }]);
    expect(await fileOf(A)).toBe('full only copy');
  });

  it('keeps the one already sent while a new one waits', async () => {
    const store = await phoneOfRosana();
    await store.addFarmCover(A, photoFiles(), aSession());
    await store.markSent(A);

    await store.addFarmCover(B, photoFiles(), aSession());

    expect((await saved()).photos).toMatchObject([
      { id: A, state: 'sent' },
      { id: B, state: 'waiting' },
    ]);
  });

  it('does not touch a photo of an animal that waits', async () => {
    const store = await phoneOfRosana();
    await store.add([aPhoto(A)], aSession(), new Map([[A, photoFiles('mine')]]));

    await store.addFarmCover(B, photoFiles(), aSession());

    expect(await fileOf(A)).toBe('full mine');
  });

  it('keeps one that waits when a farm arrives', async () => {
    const store = await phoneOfRosana();
    await store.addFarmCover(A, photoFiles('farm'), aSession());

    await store.receive(herd, await store.load());

    expect((await saved()).photos).toMatchObject([{ id: A, state: 'waiting' }]);
    expect(await fileOf(A)).toBe('full farm');
  });

  it('writes nothing for someone who left the phone', async () => {
    const store = await phoneOfRosana();
    await new PhoneStore().signIn(JUNIOR);

    const adding = store.addFarmCover(A, photoFiles(), aSession());

    await expect(adding).rejects.toThrow('Someone else');
    expect((await saved()).photos).toEqual([]);
  });

  it('keeps another person out while it waits', async () => {
    const store = await phoneOfRosana();
    await store.addFarmCover(A, photoFiles('farm'), aSession());

    const isIn = await store.signIn(JUNIOR);

    expect(isIn).toBe(false);
    expect(await fileOf(A)).toBe('full farm');
  });

  it('leaves nothing of it to another person after it was sent', async () => {
    const store = await phoneOfRosana();
    await store.addFarmCover(A, photoFiles(), aSession());
    await store.markSent(A);

    const isIn = await store.signIn(JUNIOR);

    expect(isIn).toBe(true);
    expect(await saved()).toMatchObject({ herd: null, photos: [] });
    expect(await fileOf(A)).toBeNull();
    expect(await smallIds()).toEqual([]);
  });

  it('keeps the version of the database', async () => {
    const store = await phoneOfRosana();

    await store.addFarmCover(A, photoFiles(), aSession());

    const database = await openDB('family-herd');
    expect(database.version).toBe(2);
    database.close();
  });

  it('still counts a photo of the version before as one of an animal', async () => {
    const store = await phoneOfRosana();
    const database = await openDB('family-herd', 2);
    await database.put('photos', { id: A, state: 'sent', size: 1 });
    database.close();

    await store.receive(herd, await store.load());

    expect((await saved()).photos).toEqual([]);
  });

  describe('refused by the server', () => {
    it('leaves alone, and the one before stays', async () => {
      const store = await phoneOfRosana();
      await store.addFarmCover(A, photoFiles('before'), aSession());
      await store.markSent(A);
      await store.addFarmCover(B, photoFiles(), aSession());
      await store.add([aNote('Mancando')], aSession());

      await store.removeFarmCover(B);

      const { photos, queue } = await saved();
      expect(photos).toMatchObject([{ id: A, state: 'sent' }]);
      expect(queue).toHaveLength(1);
      expect(await fileOf(A)).toBe('full before');
      expect(await fileOf(B)).toBeNull();
    });

    it('does not take away one chosen in the meantime', async () => {
      const store = await phoneOfRosana();
      await store.addFarmCover(A, photoFiles(), aSession());
      await store.addFarmCover(B, photoFiles('new'), aSession());

      await store.removeFarmCover(A);

      expect(await fileOf(B)).toBe('full new');
    });
  });
});
