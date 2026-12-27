import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';

import { sampleHerd } from '@/mock/sample-herd';
import { ANIMAL } from '@/mock/sample-ids';

import { aNote, aSession } from '../../test/phone-data';
import { PhoneStore } from './phone-store';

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

  it('is empty on a new phone', async () => {
    const data = await new PhoneStore().load();

    expect(data).toEqual({ session: null, herd: null, recentIds: [], queue: [], notices: [] });
  });

  it('keeps the records in the order they were added', async () => {
    const store = new PhoneStore();
    await store.add([first, second]);

    await store.add([third]);

    const { queue } = await saved();
    expect(queue).toEqual([
      { ...first, seq: 1, state: 'waiting' },
      { ...second, seq: 2, state: 'waiting' },
      { ...third, seq: 3, state: 'waiting' },
    ]);
  });

  it('adds nothing when one of the records cannot be written', async () => {
    const store = new PhoneStore();

    const adding = store.add([first, UNWRITABLE]);

    await expect(adding).rejects.toThrow();
    expect((await saved()).queue).toEqual([]);
  });

  it('still writes after a failure', async () => {
    const store = new PhoneStore();
    await store.add([UNWRITABLE]).catch(() => undefined);

    await store.add([first]);

    expect((await saved()).queue).toMatchObject([first]);
  });

  it('marks what was applied, and takes out what was refused with its notice', async () => {
    const store = new PhoneStore();
    await store.add([first, second]);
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
    const store = new PhoneStore();
    await store.add([first, second]);
    const answer = [
      { seq: 1, isApplied: true, notices: [] },
      { seq: 2, isApplied: false, notices: [{ ...second, code: 'AFTER_EXIT' } as const] },
    ];
    await new PhoneStore().settle(answer);
    await new PhoneStore().receive(herd, [1]);

    await store.settle(answer);

    const { queue, notices } = await saved();
    expect(queue).toEqual([]);
    expect(notices).toHaveLength(1);
  });

  it('receives the farm and takes out only the records it already has', async () => {
    const store = new PhoneStore();
    await store.add([first, second]);

    await store.receive(herd, [1]);

    const data = await saved();
    expect(data.herd).toEqual(herd);
    expect(data.queue).toMatchObject([{ seq: 2 }]);
  });

  it('asks for the farm again when it cannot read it, and keeps the queue', async () => {
    const store = new PhoneStore();
    await store.add([first]);
    await store.receive({ ...herd, animals: 'from another version' } as never, []);

    const data = await store.load();

    expect(data.herd).toBeNull();
    expect(data.queue).toMatchObject([first]);
  });

  it('keeps everything when the same person enters again', async () => {
    const store = new PhoneStore();
    await store.signIn(aSession());
    await store.add([first]);

    const isIn = await store.signIn(aSession({ token: 'new' }));

    const { session, queue } = await saved();
    expect(isIn).toBe(true);
    expect(session?.token).toBe('new');
    expect(queue).toMatchObject([first]);
  });

  it('keeps another person out while something waits', async () => {
    const store = new PhoneStore();
    await store.signIn(aSession());
    await store.add([first]);
    const before = await saved();

    const isIn = await store.signIn(aSession({ person: { id: 'junior', name: 'Junior' } }));

    expect(isIn).toBe(false);
    expect(await saved()).toEqual(before);
  });

  it('gives an empty phone to another person when nothing waits', async () => {
    const store = new PhoneStore();
    await store.signIn(aSession());
    await store.add([first, second]);
    await store.receive(herd, []);
    await store.saveRecent([ANIMAL.mimosa]);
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
      recentIds: [],
      queue: [],
      notices: [],
    });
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
    const store = new PhoneStore();
    await store.add([first]);
    const notice = { ...first, code: 'AFTER_EXIT' } as const;
    await store.settle([{ seq: 1, isApplied: false, notices: [notice, notice] }]);

    await store.dismiss(1);

    expect((await saved()).notices).toEqual([{ ...notice, id: 2 }]);
  });

  it('remembers the last animals opened', async () => {
    const store = new PhoneStore();

    await store.saveRecent([ANIMAL.mimosa, ANIMAL.boneca]);

    expect((await saved()).recentIds).toEqual([ANIMAL.mimosa, ANIMAL.boneca]);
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
