import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { sampleHerd } from '@/mock/sample-herd';
import { MEMBER } from '@/mock/sample-ids';

import { aNote, aSession, aSignIn, noteOf } from '../../test/phone-data';
import { FakeApi } from './api.fake';
import { Phone } from './phone';
import { type PhoneData, type PhoneSession, PhoneStore } from './phone-store';

const now = () => new Date('2026-12-14T15:00:00.000Z');
const herd = sampleHerd('2026-12-14');
const JUNIOR = { id: MEMBER.junior, name: 'Junior' };

/** Rosana is signed in with 'token'; both have a code for a new session. */
function newApi(): FakeApi {
  const api = new FakeApi(herd, aSignIn());
  api.invitations.set('ROSANA', aSignIn({ token: 'new-token' }));
  api.invitations.set('JUNIOR', aSignIn({ token: 'token-of-junior', person: JUNIOR }));
  return api;
}

async function openPhone(api: FakeApi): Promise<Phone> {
  const phone = new Phone(new PhoneStore(), api, now);
  await phone.open();
  return phone;
}

interface Before {
  readonly token?: string | null;
  readonly waiting?: number;
}

/** The phone of Rosana, with the farm and some records still to send. */
async function phoneOfRosana(api: FakeApi, { token = 'token', waiting = 0 }: Before = {}) {
  const store = new PhoneStore();
  await store.signIn(aSession({ token }));
  await store.receive(herd, await store.load());
  const notes = Array.from({ length: waiting }, () => aNote('Mancando'));
  await store.add(notes, aSession());
  return openPhone(api);
}

const notesIn = (farm: { notes: readonly unknown[] } | null) =>
  (farm?.notes.length ?? 0) - herd.notes.length;

describe('Phone.signIn', () => {
  beforeEach(() => {
    globalThis.indexedDB = new IDBFactory();
  });

  it('lets the person in, and receives the farm', async () => {
    const phone = await openPhone(newApi());

    const problem = await phone.signIn({ code: 'ROSANA' });

    expect(problem).toBeNull();
    await vi.waitFor(() => {
      expect(phone.getSnapshot()).toMatchObject({ session: { person: { name: 'Rosana' } }, herd });
    });
  });

  it.each(['unreachable', 'too-many-attempts', 'failed'] as const)(
    'says why it did not work: %s',
    async (reason) => {
      const api = newApi();
      api.problem = reason;
      const phone = await openPhone(api);

      const problem = await phone.signIn({ code: 'ROSANA' });

      expect(problem).toEqual({ reason });
      expect(phone.getSnapshot().session).toBeNull();
    },
  );

  it('says that a code does not work', async () => {
    const phone = await openPhone(newApi());

    const problem = await phone.signIn({ code: 'WRONG' });

    expect(problem).toEqual({ reason: 'unauthenticated' });
  });

  it('says that the phone could not save', async () => {
    class FullStore extends PhoneStore {
      override signIn(): Promise<boolean> {
        return Promise.reject(new DOMException('No space left', 'QuotaExceededError'));
      }
    }
    const phone = new Phone(new FullStore(), newApi(), now);
    await phone.open();

    const problem = await phone.signIn({ code: 'ROSANA' });

    expect(problem).toEqual({ reason: 'not-saved' });
  });

  it('lets the person in when only reading the phone again fails', async () => {
    class ClosingStore extends PhoneStore {
      private isClosed = false;

      override async signIn(session: PhoneSession): Promise<boolean> {
        const isIn = await super.signIn(session);
        this.isClosed = true;
        return isIn;
      }

      override load(): Promise<PhoneData> {
        if (!this.isClosed) return super.load();
        this.isClosed = false;
        return Promise.reject(new DOMException('Closed', 'InvalidStateError'));
      }
    }
    const phone = new Phone(new ClosingStore(), newApi(), now);
    await phone.open();

    const problem = await phone.signIn({ code: 'ROSANA' });

    expect(problem).toBeNull();
    await vi.waitFor(() => {
      expect(phone.getSnapshot().herd).toEqual(herd);
    });
  });

  it('keeps showing and recording after the session ends', async () => {
    const api = newApi();
    api.sessions.clear();
    const phone = await phoneOfRosana(api);
    await phone.sync();

    const problem = await phone.record([noteOf('Mancando')]);
    await phone.sync();

    expect(problem).toBeNull();
    expect(notesIn(phone.getSnapshot().herd)).toBe(1);
    expect(phone.getSnapshot().sending).toEqual({ status: 'signed-out', count: 1, photoCount: 0 });
  });

  it('sends what waited when the same person enters again', async () => {
    const api = newApi();
    const phone = await phoneOfRosana(api, { token: null, waiting: 2 });

    await phone.signIn({ code: 'ROSANA' });

    await vi.waitFor(() => {
      expect(phone.getSnapshot().sending).toEqual({ status: 'sent', count: 0, photoCount: 0 });
    });
    expect(notesIn(api.farm)).toBe(2);
  });

  it('keeps everything as it was when someone else tries to enter', async () => {
    const api = newApi();
    const phone = await phoneOfRosana(api, { token: null, waiting: 2 });
    const before = phone.getSnapshot();

    const problem = await phone.signIn({ code: 'JUNIOR' });

    expect(problem).toEqual({ reason: 'someone-else', owner: 'Rosana', count: 2, photoCount: 0 });
    expect(phone.getSnapshot()).toEqual(before);
    expect(api.pushes).toEqual([]);
  });

  it('changes the person when nothing waits', async () => {
    const phone = await phoneOfRosana(newApi());

    const problem = await phone.signIn({ code: 'JUNIOR' });
    await phone.sync();
    await phone.record([noteOf('Do Junior')]);

    expect(problem).toBeNull();
    expect(phone.getSnapshot().herd?.notes.at(-1)?.registeredBy).toBe(MEMBER.junior);
  });

  it('does not use the link while there is something to send', async () => {
    const api = newApi();
    const phone = await phoneOfRosana(api, { waiting: 1 });

    const problem = await phone.signIn({ link: 'ROSANA' });

    expect(problem).toEqual({ reason: 'send-first', count: 1, photoCount: 0 });
    expect(api.invitations.has('ROSANA')).toBe(true);
  });

  it('asks the browser to keep the records', async () => {
    const persist = vi.fn(() => Promise.resolve(true));
    vi.stubGlobal('navigator', { storage: { persist } });
    const phone = await openPhone(newApi());

    await phone.signIn({ code: 'ROSANA' });

    expect(persist).toHaveBeenCalledOnce();
  });

  it.each([
    ['has no storage', {}],
    ['refuses', { storage: { persist: () => Promise.resolve(false) } }],
    ['fails', { storage: { persist: () => Promise.reject(new Error('No')) } }],
  ])('lets the person in when the browser %s', async (_case, navigator) => {
    vi.stubGlobal('navigator', navigator);
    const phone = await openPhone(newApi());

    const problem = await phone.signIn({ code: 'ROSANA' });

    expect(problem).toBeNull();
  });
});
