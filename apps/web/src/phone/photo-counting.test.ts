import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { sampleHerd } from '@/mock/sample-herd';
import { MEMBER } from '@/mock/sample-ids';

import { aSession, aSignIn, noteOf, photoFiles, photoOf } from '../../test/phone-data';
import { FakeApi } from './api.fake';
import { Phone } from './phone';
import { PhoneStore } from './phone-store';

const now = () => new Date('2026-12-14T15:00:00.000Z');
const herd = sampleHerd('2026-12-14');
const PHOTO = '019b0000-0000-7000-8000-000000000001';
const LATER_PHOTO = '019b0000-0000-7000-8000-000000000002';

/** The phone of Rosana, who took a photo without internet. */
async function phoneWithPhoto() {
  const store = new PhoneStore();
  await store.signIn(aSession());
  await store.receive(herd, await store.load());
  const api = new FakeApi(herd, aSignIn());
  api.problem = 'unreachable';
  const phone = new Phone(store, api, now);
  await phone.open();
  await phone.record([photoOf(PHOTO)], new Map([[PHOTO, photoFiles()]]));
  await phone.sync();
  return { phone, api };
}

const sendingOf = (phone: Phone) => phone.getSnapshot().sending;

describe('Phone, counting what waits', () => {
  beforeEach(() => {
    globalThis.indexedDB = new IDBFactory();
  });

  it('counts a photo once, and not also as a record', async () => {
    const { phone } = await phoneWithPhoto();

    await phone.record([noteOf('Mancando')]);

    expect(sendingOf(phone)).toMatchObject({ count: 1, photoCount: 1 });
  });

  it('no longer counts a photo that was deleted', async () => {
    const { phone } = await phoneWithPhoto();

    await phone.record([{ type: 'voidRecord', data: { recordType: 'photo', recordId: PHOTO } }]);

    expect(sendingOf(phone)).toMatchObject({ count: 1, photoCount: 0 });
  });

  it('waits calmly when the storage cannot be reached', async () => {
    const { phone, api } = await phoneWithPhoto();
    api.problem = null;
    api.storageProblem = 'unreachable';

    await phone.sync();

    await vi.waitFor(() => {
      expect(sendingOf(phone)).toEqual({ status: 'waiting', count: 0, photoCount: 1 });
    });
  });

  it('says that it could not send to who asked for it', async () => {
    const { phone, api } = await phoneWithPhoto();
    api.problem = null;
    api.storageProblem = 'unreachable';

    await phone.sync({ isAsked: true });

    await vi.waitFor(() => {
      expect(sendingOf(phone)).toEqual({ status: 'failed', count: 0, photoCount: 1 });
    });
  });

  it('says that something is wrong when the storage refuses', async () => {
    const { phone, api } = await phoneWithPhoto();
    api.problem = null;
    api.storageProblem = 'failed';

    await phone.sync();

    await vi.waitFor(() => {
      expect(sendingOf(phone).status).toBe('failed');
    });
  });

  it('only waits, after a failure, when there is no internet any more', async () => {
    const { phone, api } = await phoneWithPhoto();
    api.problem = null;
    api.storageProblem = 'failed';
    await phone.sync();
    await vi.waitUntil(() => sendingOf(phone).status === 'failed');
    api.problem = 'unreachable';

    await phone.sync();

    expect(sendingOf(phone)).toEqual({ status: 'waiting', count: 0, photoCount: 1 });
  });

  it('says that a photo failed while others of the family arrive', async () => {
    const { phone, api } = await phoneWithPhoto();
    api.problem = null;
    api.confirmProblems.set(PHOTO, 'failed');
    api.farm = {
      ...herd,
      photos: herd.photos.map((photo) => ({ ...photo, uploadedAt: '2026-12-14T12:00:00.000Z' })),
    };
    const slow = Promise.withResolvers<undefined>();
    api.duringReceive = () => slow.promise;

    await phone.sync();

    await vi.waitUntil(() => phone.getSnapshot().photosHere.isReceiving);
    expect(sendingOf(phone).status).toBe('failed');
    slow.resolve(undefined);
  });

  it('waits calmly with a photo taken after the answer to who asked', async () => {
    const { phone, api } = await phoneWithPhoto();
    api.problem = null;
    api.farm = {
      ...herd,
      photos: herd.photos.map((photo) => ({ ...photo, uploadedAt: '2026-12-14T12:00:00.000Z' })),
    };
    const slow = Promise.withResolvers<undefined>();
    api.duringReceive = () => slow.promise;
    await phone.sync({ isAsked: true });
    await vi.waitUntil(() => phone.getSnapshot().photosHere.isReceiving);
    api.storageProblem = 'unreachable';

    await phone.record([photoOf(LATER_PHOTO)], new Map([[LATER_PHOTO, photoFiles()]]));
    await phone.sync();
    slow.resolve(undefined);

    await vi.waitFor(() => {
      expect(sendingOf(phone)).toEqual({ status: 'waiting', count: 0, photoCount: 1 });
    });
  });

  it('says that it is sending from the records to the last photo, without a blink', async () => {
    const { phone, api } = await phoneWithPhoto();
    api.problem = null;
    const heard: string[] = [];
    phone.subscribe(() => {
      if (heard.at(-1) !== sendingOf(phone).status) heard.push(sendingOf(phone).status);
    });

    await phone.sync();

    await vi.waitFor(() => {
      expect(sendingOf(phone)).toEqual({ status: 'sent', count: 0, photoCount: 0 });
    });
    expect(heard).toEqual(['sending', 'sent']);
  });

  it('does not say that it is sending while photos of the family arrive', async () => {
    const { phone, api } = await phoneWithPhoto();
    api.problem = null;
    api.farm = {
      ...herd,
      photos: herd.photos.map((photo) => ({ ...photo, uploadedAt: '2026-12-14T12:00:00.000Z' })),
    };
    const slow = Promise.withResolvers<undefined>();
    api.duringReceive = () => slow.promise;

    await phone.sync();

    await vi.waitUntil(() => api.receivedFiles.length === 1);
    expect(sendingOf(phone).status).toBe('sent');
    expect(phone.getSnapshot().photosHere.isReceiving).toBe(true);
    slow.resolve(undefined);
  });

  it('refuses someone else while a photo waits, with every record sent', async () => {
    const { phone, api } = await phoneWithPhoto();
    api.problem = null;
    api.storageProblem = 'unreachable';
    await phone.sync();
    await vi.waitUntil(() => sendingOf(phone).status === 'waiting');
    api.sessions.clear();
    await phone.sync();
    const junior = { id: MEMBER.junior, name: 'Junior' };
    api.invitations.set('JUNIOR', aSignIn({ token: 'other', person: junior }));

    const problem = await phone.signIn({ code: 'JUNIOR' });

    expect(problem).toEqual({ reason: 'someone-else', owner: 'Rosana', count: 0, photoCount: 1 });
  });

  it('asks to send the photos before using a link', async () => {
    const { phone, api } = await phoneWithPhoto();
    api.invitations.set('LINK', aSignIn({ token: 'other' }));

    const problem = await phone.signIn({ link: 'LINK' });

    expect(problem).toEqual({ reason: 'send-first', count: 0, photoCount: 1 });
    expect(api.invitations.has('LINK')).toBe(true);
  });
});
