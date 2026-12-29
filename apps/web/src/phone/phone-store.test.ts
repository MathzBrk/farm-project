import { IDBFactory } from 'fake-indexeddb';
import { openDB } from 'idb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { sampleHerd } from '@/mock/sample-herd';
import { ANIMAL } from '@/mock/sample-ids';

import { aNote, aSession } from '../../test/phone-data';
import { PhoneStore } from './phone-store';

/** A phone where Rosana already entered. */
async function phoneOfRosana(): Promise<PhoneStore> {
  const store = new PhoneStore();
  await store.signIn(aSession());
  return store;
}

const herd = sampleHerd('2026-12-14');
const [first, second, third] = [aNote('first'), aNote('second'), aNote('third')];

/** What is on the disk: another store reads it, as the app does when it opens again. */
const saved = () => new PhoneStore().load();

/** A value that cannot be written makes the whole transaction fail, as a full phone does. */
const UNWRITABLE = { ...second, animal: (() => 'Mimosa') as unknown as string };

describe('PhoneStore', () => {
  beforeEach(() => {
    globalThis.indexedDB = new IDBFactory();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('is empty on a new phone', async () => {
    const data = await new PhoneStore().load();

    expect(data).toEqual({
      session: null,
      herd: null,
      receiptId: null,
      recentIds: [],
      queue: [],
      notices: [],
      photos: [],
    });
  });

  it('keeps the records in the order they were added', async () => {
    const store = await phoneOfRosana();
    await store.add([first, second], aSession());

    await store.add([third], aSession());

    const { queue } = await saved();
    expect(queue).toEqual([
      { ...first, seq: 1, state: 'waiting' },
      { ...second, seq: 2, state: 'waiting' },
      { ...third, seq: 3, state: 'waiting' },
    ]);
  });

  it('adds nothing when one of the records cannot be written', async () => {
    const store = await phoneOfRosana();

    const adding = store.add([first, UNWRITABLE], aSession());

    await expect(adding).rejects.toThrow();
    expect((await saved()).queue).toEqual([]);
  });

  it('says that the phone is full, and not only that a write was cut', async () => {
    const store = await phoneOfRosana();
    // eslint-disable-next-line @typescript-eslint/unbound-method -- called with its own `this`
    const { add } = IDBObjectStore.prototype;
    vi.spyOn(IDBObjectStore.prototype, 'add').mockImplementation(function (
      this: IDBObjectStore,
      value,
    ) {
      const request = add.call(this, value);
      // As the browser does: the writes that did not finish only hear that they were cut.
      (this.transaction as unknown as { _abort: (reason: string) => void })._abort(
        'QuotaExceededError',
      );
      return request;
    });

    const adding = store.add([first], aSession());

    await expect(adding).rejects.toMatchObject({ name: 'QuotaExceededError' });
  });

  it('still writes after a failure', async () => {
    const store = await phoneOfRosana();
    await store.add([UNWRITABLE], aSession()).catch(() => undefined);

    await store.add([first], aSession());

    expect((await saved()).queue).toMatchObject([first]);
  });

  it('marks what was applied, and takes out what was refused with its notice', async () => {
    const store = await phoneOfRosana();
    await store.add([first, second], aSession());
    const notice = { ...second, code: 'AFTER_EXIT' } as const;

    await store.settle([
      { seq: 1, isApplied: true, notices: [] },
      { seq: 2, isApplied: false, notices: [notice] },
    ]);

    const { queue, notices } = await saved();
    expect(queue).toEqual([{ ...first, seq: 1, state: 'applied' }]);
    expect(notices).toEqual([{ ...notice, id: 1 }]);
  });

  it('does not bring back or repeat what another tab already settled', async () => {
    const store = await phoneOfRosana();
    await store.add([first, second], aSession());
    const answer = [
      { seq: 1, isApplied: true, notices: [] },
      { seq: 2, isApplied: false, notices: [{ ...second, code: 'AFTER_EXIT' } as const] },
    ];
    await new PhoneStore().settle(answer);
    await new PhoneStore().receive(herd, await saved());

    await store.settle(answer);

    const { queue, notices } = await saved();
    expect(queue).toEqual([]);
    expect(notices).toHaveLength(1);
  });

  it('keeps a warning that only this tab received', async () => {
    const store = await phoneOfRosana();
    await store.add([first], aSession());
    await new PhoneStore().settle([{ seq: 1, isApplied: true, notices: [] }]);
    const notice = { ...first, code: 'EAR_TAG_TAKEN' } as const;

    await store.settle([{ seq: 1, isApplied: true, notices: [notice] }]);

    const { queue, notices } = await saved();
    expect(queue).toEqual([{ ...first, seq: 1, state: 'applied' }]);
    expect(notices).toEqual([{ ...notice, id: 1 }]);
  });

  it('receives the farm and takes out only the records it already has', async () => {
    const store = await phoneOfRosana();
    await store.add([first, second], aSession());

    await store.settle([{ seq: 1, isApplied: true, notices: [] }]);

    const isIn = await store.receive(herd, await store.load());

    const data = await saved();
    expect(isIn).toBe(true);
    expect(data.herd).toEqual(herd);
    expect(data.queue).toMatchObject([{ seq: 2, state: 'waiting' }]);
  });

  it('keeps a record that was applied after the farm was asked for', async () => {
    const store = await phoneOfRosana();
    await store.add([first], aSession());
    const asked = await store.load();
    await store.settle([{ seq: 1, isApplied: true, notices: [] }]);

    await store.receive(herd, asked);

    expect((await saved()).queue).toMatchObject([{ seq: 1, state: 'applied' }]);
  });

  it('ignores an old farm that arrives after a newer one, from another tab', async () => {
    const store = await phoneOfRosana();
    const asked = await store.load();
    await new PhoneStore().receive(herd, await saved());

    const isIn = await store.receive({ ...herd, notes: [] }, asked);

    expect(isIn).toBe(false);
    expect((await saved()).herd).toEqual(herd);
  });

  it('asks for the farm again when it cannot read it, and keeps the queue', async () => {
    const store = await phoneOfRosana();
    await store.add([first], aSession());
    await store.receive({ ...herd, animals: 'from another version' } as never, await store.load());

    const data = await store.load();

    expect(data.herd).toBeNull();
    expect(data.queue).toMatchObject([first]);
  });

  it('keeps everything when the same person enters again', async () => {
    const store = await phoneOfRosana();
    await store.add([first], aSession());

    const isIn = await store.signIn(aSession({ token: 'new' }));

    const { session, queue } = await saved();
    expect(isIn).toBe(true);
    expect(session?.token).toBe('new');
    expect(queue).toMatchObject([first]);
  });

  it('keeps another person out while something waits', async () => {
    const store = await phoneOfRosana();
    await store.add([first], aSession());
    const before = await saved();

    const isIn = await store.signIn(aSession({ person: { id: 'junior', name: 'Junior' } }));

    expect(isIn).toBe(false);
    expect(await saved()).toEqual(before);
  });

  it('takes the same person on another farm as someone else', async () => {
    const store = await phoneOfRosana();
    await store.add([first], aSession());

    const isIn = await store.signIn(aSession({ farm: { id: 'other', name: 'Outra' } }));

    expect(isIn).toBe(false);
  });

  it('gives an empty phone to another person when nothing waits', async () => {
    const store = await phoneOfRosana();
    await store.add([first, second], aSession());
    await store.receive(herd, await store.load());
    await store.saveRecent([ANIMAL.mimosa], aSession());
    await store.settle([
      { seq: 1, isApplied: true, notices: [] },
      { seq: 2, isApplied: false, notices: [{ ...second, code: 'AFTER_EXIT' }] },
    ]);
    const junior = aSession({ person: { id: 'junior', name: 'Junior' } });

    const isIn = await store.signIn(junior);

    expect(isIn).toBe(true);
    expect(await saved()).toEqual({
      session: junior,
      herd: null,
      receiptId: null,
      recentIds: [],
      queue: [],
      notices: [],
      photos: [],
    });
  });

  it.each([
    ['another person', aSession({ person: { id: 'junior', name: 'Junior' } })],
    ['the same person on another farm', aSession({ farm: { id: 'other', name: 'Outra' } })],
  ])('does not put a record in the queue of %s', async (_owner, session) => {
    const store = await phoneOfRosana();
    await new PhoneStore().signIn(session);

    const adding = store.add([first], aSession());

    await expect(adding).rejects.toThrow();
    expect((await saved()).queue).toEqual([]);
  });

  it('ignores a farm that is no longer the one of this phone', async () => {
    const store = new PhoneStore();
    await store.signIn(aSession({ farm: { id: 'other', name: 'Outra' } }));

    await store.receive(herd, await store.load());

    expect((await saved()).herd).toBeNull();
  });

  it('ends the session and keeps the person', async () => {
    const store = new PhoneStore();
    await store.signIn(aSession({ token: 'old' }));

    await store.endSession('old');

    expect((await saved()).session).toEqual(aSession({ token: null }));
  });

  it('does not end a session that started in the meantime', async () => {
    const store = new PhoneStore();
    await store.signIn(aSession({ token: 'new' }));

    await store.endSession('old');

    expect((await saved()).session?.token).toBe('new');
  });

  it('forgets a notice that was read', async () => {
    const store = await phoneOfRosana();
    await store.add([first], aSession());
    const notice = { ...first, code: 'AFTER_EXIT' } as const;
    await store.settle([{ seq: 1, isApplied: false, notices: [notice, notice] }]);

    await store.dismiss(1);

    expect((await saved()).notices).toEqual([{ ...notice, id: 2 }]);
  });

  it('remembers the last animals opened', async () => {
    const store = await phoneOfRosana();

    await store.saveRecent([ANIMAL.mimosa, ANIMAL.boneca], aSession());

    expect((await saved()).recentIds).toEqual([ANIMAL.mimosa, ANIMAL.boneca]);
  });

  it('does not give the last animals of an old tab to who entered later', async () => {
    const store = await phoneOfRosana();
    await store.signIn(aSession({ person: { id: 'junior', name: 'Junior' } }));

    await store.saveRecent([ANIMAL.mimosa], aSession());

    expect((await saved()).recentIds).toEqual([]);
  });

  it('makes way for a newer version of the app in another tab', async () => {
    await new PhoneStore().load();

    const newer = await openDB('family-herd', 3);

    expect(newer.version).toBe(3);
  });

  it('tries to open again after it could not', async () => {
    const working = globalThis.indexedDB;
    globalThis.indexedDB = {
      open: () => {
        throw new Error('The phone refused');
      },
    } as unknown as IDBFactory;
    const store = new PhoneStore();
    await store.load().catch(() => undefined);
    globalThis.indexedDB = working;

    const data = await store.load();

    expect(data.queue).toEqual([]);
  });
});
