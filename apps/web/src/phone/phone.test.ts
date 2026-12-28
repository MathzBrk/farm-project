import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';

import type { HerdOperation } from '@/herd/operations';
import { sampleHerd } from '@/mock/sample-herd';
import { ANIMAL, MEMBER } from '@/mock/sample-ids';

import { aSession, aSignIn, noteOf } from '../../test/phone-data';
import { FakeApi } from './api.fake';
import { Phone } from './phone';
import { PhoneStore } from './phone-store';

const NOW = new Date('2026-12-14T15:00:00.000Z');
const now = () => NOW;
const herd = sampleHerd('2026-12-14');

/** No internet: what is recorded stays on the phone. */
function noInternet(): FakeApi {
  const api = new FakeApi(herd, aSignIn());
  api.problem = 'unreachable';
  return api;
}

/** The phone of Rosana, who already received the farm. */
async function phoneOfRosana(store = new PhoneStore()): Promise<Phone> {
  await store.signIn(aSession());
  await store.receive(herd, await store.load());
  const phone = new Phone(store, noInternet(), now);
  await phone.open();
  return phone;
}

/** What the person sees after closing the app and opening it again. */
async function reopened() {
  const phone = new Phone(new PhoneStore(), noInternet(), now);
  await phone.open();
  return phone.getSnapshot();
}

/** The phone stops writing from now on, as when it is full. */
class FullStore extends PhoneStore {
  override add(): Promise<void> {
    return Promise.reject(new DOMException('No space left', 'QuotaExceededError'));
  }
}

const deathOf = (animalId: string): HerdOperation => ({
  type: 'registerExit',
  data: { animalId, leftOn: '2026-12-14', reason: 'died', deathCause: null },
});

describe('Phone', () => {
  beforeEach(() => {
    globalThis.indexedDB = new IDBFactory();
  });

  it('opens with nobody on a new phone', async () => {
    const phone = new Phone(new PhoneStore(), noInternet(), now);

    await phone.open();

    expect(phone.getSnapshot()).toMatchObject({ isOpen: true, session: null, herd: null });
  });

  it('shows what was recorded right away, with who recorded it', async () => {
    const phone = await phoneOfRosana();

    const problem = await phone.record([noteOf('Mancando')]);

    expect(problem).toBeNull();
    expect(phone.getSnapshot().herd?.notes.at(-1)).toMatchObject({
      body: 'Mancando',
      registeredBy: MEMBER.rosana,
      registeredAt: NOW.toISOString(),
    });
    expect(phone.getSnapshot().sending.count).toBe(1);
  });

  it('shows the same herd after it is closed and opened again', async () => {
    const phone = await phoneOfRosana();
    await phone.record([noteOf('Mancando')]);
    await phone.record([deathOf(ANIMAL.fumaca)]);
    await phone.sync();

    const state = await reopened();

    expect(state).toEqual(phone.getSnapshot());
  });

  it('saves none when one is refused', async () => {
    const phone = await phoneOfRosana();

    const problem = await phone.record([
      noteOf('Mancando'),
      deathOf(ANIMAL.malhada),
      noteOf('De novo'),
    ]);

    expect(problem).not.toBeNull();
    expect((await reopened()).sending.count).toBe(0);
  });

  it('says that it could not save on a full phone', async () => {
    const phone = await phoneOfRosana(new FullStore());

    const problem = await phone.record([noteOf('Mancando')]);

    expect(problem).toBe('NOT_SAVED');
    expect(phone.getSnapshot().herd).toEqual(herd);
  });

  it('checks without saving', async () => {
    const phone = await phoneOfRosana();

    const problem = phone.check([deathOf(ANIMAL.fumaca)]);

    expect(problem).toBeNull();
    expect(phone.getSnapshot().herd).toEqual(herd);
  });

  it('says why something cannot be recorded', async () => {
    const phone = await phoneOfRosana();

    const problem = phone.check([deathOf(ANIMAL.malhada)]);

    expect(problem).toBe('ALREADY_RECORDED');
  });

  it('keeps the name of the animal with each record', async () => {
    const phone = await phoneOfRosana();

    await phone.record([noteOf('Mancando')]);

    expect((await new PhoneStore().load()).queue).toMatchObject([{ animal: 'Mimosa' }]);
  });

  it('remembers the last three animals opened', async () => {
    const phone = await phoneOfRosana();
    await phone.markOpened(ANIMAL.mimosa);
    await phone.markOpened(ANIMAL.boneca);
    await phone.markOpened(ANIMAL.estrela);

    await phone.markOpened(ANIMAL.mimosa);

    expect((await reopened()).recentIds).toEqual([ANIMAL.mimosa, ANIMAL.estrela, ANIMAL.boneca]);
  });

  it('tells who is listening, until they stop', async () => {
    const phone = await phoneOfRosana();
    const heard = new Set<number>();
    const stop = phone.subscribe(() => {
      heard.add(phone.getSnapshot().sending.count);
    });
    await phone.record([noteOf('Mancando')]);
    stop();

    await phone.record([noteOf('De novo')]);

    expect([...heard]).toEqual([1]);
  });
});
