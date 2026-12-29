import { IDBFactory } from 'fake-indexeddb';
import { openDB } from 'idb';
import { beforeEach, describe, expect, it } from 'vitest';

import { sampleHerd } from '@/mock/sample-herd';

import { aNote, aPhoto, aSession, photoFiles } from '../../test/phone-data';
import { PhoneStore } from './phone-store';

const herd = sampleHerd('2026-12-14');
const JUNIOR = aSession({ person: { id: 'junior', name: 'Junior' } });

/** A phone where Rosana already entered. */
async function phoneOfRosana(): Promise<PhoneStore> {
  const store = new PhoneStore();
  await store.signIn(aSession());
  return store;
}

/** What is on the disk: another store reads it, as the app does when it opens again. */
const saved = () => new PhoneStore().load();
const fileOf = async (photoId: string) =>
  (await new PhoneStore().readPhotoFile(photoId))?.text() ?? null;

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
