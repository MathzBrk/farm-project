import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';

import { newId } from '@/lib/new-id';
import { sampleHerd } from '@/mock/sample-herd';

import { aSession, aSignIn } from '../../test/phone-data';
import { FakeApi } from './api.fake';
import { Phone } from './phone';
import { type NewEntry, PhoneStore } from './phone-store';

const REGISTERED_AT = '2026-12-14T15:00:00.000Z';
const herd = sampleHerd('2026-12-14');
const newApi = () => new FakeApi(herd, aSignIn());

/** The phone of Rosana, open, with the farm and with `entries` still to send. */
async function phoneWith(api: FakeApi, entries: readonly NewEntry[]): Promise<Phone> {
  const store = new PhoneStore();
  await store.signIn(aSession());
  await store.receive(herd, await store.load());
  await store.add(entries, aSession());
  const phone = new Phone(store, api, () => new Date(REGISTERED_AT));
  await phone.open();
  return phone;
}

describe('Phone.sync, notices about photos', () => {
  beforeEach(() => {
    globalThis.indexedDB = new IDBFactory();
  });

  it('has none when two people delete the same photo', async () => {
    const api = newApi();
    const deletion = (): NewEntry => ({
      animal: 'Estrela',
      operation: {
        id: newId(),
        registeredAt: REGISTERED_AT,
        type: 'voidRecord',
        data: { recordType: 'photo', recordId: herd.photos[0]?.id ?? '' },
      },
    });
    await api.push('token', [deletion().operation]);
    const phone = await phoneWith(api, [deletion()]);

    await phone.sync();

    expect(phone.getSnapshot().notices).toEqual([]);
    expect(phone.getSnapshot().herd?.photos).toEqual(herd.photos.slice(1));
  });

  it('has one when the photo chosen as cover was deleted by someone else', async () => {
    const api = newApi();
    const [photo] = herd.photos;
    if (!photo) throw new Error('A photo is needed');
    const by = { registeredAt: REGISTERED_AT };
    await api.push('token', [
      {
        ...by,
        id: 'deletion',
        type: 'voidRecord',
        data: { recordType: 'photo', recordId: photo.id },
      },
    ]);
    const { animalId, id: photoId } = photo;
    const choice = {
      ...by,
      id: 'choice',
      type: 'setCoverPhoto',
      data: { animalId, photoId },
    } as const;
    const phone = await phoneWith(api, [{ animal: 'Estrela', operation: choice }]);

    await phone.sync();

    expect(phone.getSnapshot().notices).toMatchObject([
      { animal: 'Estrela', code: 'RECORD_NOT_FOUND', operation: choice },
    ]);
  });
});
