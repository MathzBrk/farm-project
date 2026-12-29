import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';

import type { RecordedOperation } from '@/herd/operations';
import { newId } from '@/lib/new-id';
import { sampleHerd } from '@/mock/sample-herd';
import { ANIMAL, MEMBER } from '@/mock/sample-ids';

import { aNote, aSession, aSignIn, noteOf } from '../../test/phone-data';
import { FakeApi } from './api.fake';
import { Phone } from './phone';
import { type NewEntry, PhoneStore } from './phone-store';

const now = () => new Date('2026-12-14T15:00:00.000Z');
const REGISTERED_AT = '2026-12-14T15:00:00.000Z';
const herd = sampleHerd('2026-12-14');
const CALVING_ID = newId();
const CALF_ID = newId();

/** The phone of Rosana, open, with the farm and with `entries` still to send. */
async function phoneWith(api: FakeApi, entries: readonly NewEntry[] = []): Promise<Phone> {
  const store = new PhoneStore();
  await store.signIn(aSession());
  await store.receive(herd, await store.load());
  await store.add(entries, aSession());
  return openPhone(api, store);
}

async function openPhone(api: FakeApi, store = new PhoneStore()): Promise<Phone> {
  const phone = new Phone(store, api, now);
  await phone.open();
  return phone;
}

const newApi = () => new FakeApi(herd, aSignIn());

const notes = (count: number) =>
  Array.from({ length: count }, (_, i) => aNote(`Nota ${String(i)}`));
const bodiesIn = (farm: { notes: readonly { body: string }[] } | null) =>
  farm?.notes.slice(herd.notes.length).map(({ body }) => body);

const calvingOf = (
  cowId: string,
  calves: readonly { animalId: string; name: string | null; earTag: string | null }[],
): NewEntry => ({
  animal: 'Estrela',
  operation: {
    id: 'calving-operation',
    registeredAt: REGISTERED_AT,
    type: 'registerCalving',
    data: {
      calvingId: CALVING_ID,
      cowId,
      inseminationId: null,
      occurredOn: '2026-12-14',
      stillbornCount: 0,
      fatherName: null,
      calves: calves.map((calf) => ({ ...calf, sex: 'F', breed: null })),
    },
  },
});

const saleOf = (animalId: string): RecordedOperation => ({
  id: 'sale',
  registeredAt: '2026-12-10T12:00:00.000Z',
  type: 'registerExit',
  data: {
    animalId,
    leftOn: '2026-12-10',
    reason: 'sold',
    salePriceInCents: null,
    buyer: null,
  },
});

const renameTo = (name: string): NewEntry => ({
  animal: 'Mimosa',
  operation: {
    id: newId(),
    registeredAt: REGISTERED_AT,
    type: 'updateAnimal',
    data: { animalId: ANIMAL.mimosa, changes: { name } },
  },
});
const nameOfMimosa = ({ farm }: FakeApi) =>
  farm.animals.find(({ id }) => id === ANIMAL.mimosa)?.name;

/** The locks that a browser shares between its tabs, which jsdom does not have: one at a time. */
function withLocks(): void {
  let last: Promise<unknown> = Promise.resolve();
  const request = (_name: string, work: () => Promise<unknown>) => {
    const turn = last.then(work);
    last = turn.catch(() => undefined);
    return turn;
  };
  Object.defineProperty(navigator, 'locks', { value: { request }, configurable: true });
  onTestFinished(() => {
    Reflect.deleteProperty(navigator, 'locks');
  });
}

/** Time for a tab that does not wait for its turn to send everything. */
const enoughToOvertake = () => new Promise((resolve) => setTimeout(resolve, 100));

describe('Phone.sync', () => {
  beforeEach(() => {
    globalThis.indexedDB = new IDBFactory();
  });

  it('sends everything in order, 50 at a time', async () => {
    const api = newApi();
    const entries = notes(120);
    const phone = await phoneWith(api, entries);

    await phone.sync();

    expect(api.pushes.map(({ length }) => length)).toEqual([50, 50, 20]);
    expect(api.pushes.flat().map(({ id }) => id)).toEqual(
      entries.map(({ operation }) => operation.id),
    );
    expect(phone.getSnapshot().sending).toEqual({ status: 'sent', count: 0 });
    expect((await new PhoneStore().load()).queue).toEqual([]);
  });

  it('receives what the others recorded, and shows it after a reload', async () => {
    const api = newApi();
    const phone = await phoneWith(api);
    await api.push('token', [aNote('Do Junior').operation]);

    await phone.sync();

    expect(bodiesIn(phone.getSnapshot().herd)).toEqual(['Do Junior']);
    expect(bodiesIn((await openPhone(api)).getSnapshot().herd)).toEqual(['Do Junior']);
  });

  it('sends right after recording', async () => {
    const api = newApi();
    const phone = await phoneWith(api);

    await phone.record([noteOf('Mancando')]);
    await phone.sync();

    expect(bodiesIn(api.farm)).toEqual(['Mancando']);
  });

  it('records once what is sent again after a lost answer', async () => {
    const api = newApi();
    api.losesNextAnswer = true;
    const phone = await phoneWith(api, notes(2));
    await phone.sync();
    const afterTheLoss = phone.getSnapshot().sending;

    await phone.sync();

    expect(afterTheLoss).toEqual({ status: 'waiting', count: 2 });
    expect(phone.getSnapshot().sending).toEqual({ status: 'sent', count: 0 });
    expect(bodiesIn(phone.getSnapshot().herd)).toEqual(['Nota 0', 'Nota 1']);
  });

  it('leaves a newer edit alone when an old one is sent again after a lost answer', async () => {
    const api = newApi();
    api.losesNextAnswer = true;
    const phone = await phoneWith(api, [renameTo('Errado')]);
    await phone.sync();
    await api.push('token', [renameTo('Certo').operation]);

    await phone.sync();

    expect(phone.getSnapshot().sending).toEqual({ status: 'sent', count: 0 });
    expect(nameOfMimosa(api)).toBe('Certo');
  });

  it('does not let a slow tab replace a newer edit without the locks of the browser', async () => {
    const api = newApi();
    const slow = Promise.withResolvers<undefined>();
    api.beforePush = () => slow.promise;
    const one = await phoneWith(api, [renameTo('Errado')]);
    const other = await openPhone(api);
    const first = one.sync();
    await vi.waitUntil(() => api.beforePush === null);
    await other.record([renameTo('Certo').operation]);

    await other.sync();
    slow.resolve(undefined);
    await first;

    expect(nameOfMimosa(api)).toBe('Certo');
  });

  it('shows a record once when the farm already has it but the answer never came', async () => {
    const api = newApi();
    const [note] = notes(1);
    if (!note) throw new Error('A note is needed');
    await api.push('token', [note.operation]);
    api.failsAt = note.operation.id;
    const phone = await phoneWith(api, [note]);

    await phone.sync();

    expect(phone.getSnapshot().sending.count).toBe(1);
    expect(bodiesIn(phone.getSnapshot().herd)).toEqual(['Nota 0']);
  });

  it('keeps what came without a result, and stops', async () => {
    const api = newApi();
    const entries = notes(3);
    api.failsAt = entries[2]?.operation.id ?? null;
    const phone = await phoneWith(api, entries);

    await phone.sync();

    expect(api.pushes).toHaveLength(1);
    expect(phone.getSnapshot().sending).toEqual({ status: 'failed', count: 1 });
  });

  it('receives the farm even when the first record always fails', async () => {
    const api = newApi();
    const entries = notes(2);
    await api.push('token', [aNote('Do Junior').operation]);
    api.failsAt = entries[0]?.operation.id ?? null;
    const phone = await phoneWith(api, entries);

    await phone.sync();

    expect(bodiesIn(phone.getSnapshot().herd)).toEqual(['Do Junior', 'Nota 0', 'Nota 1']);
    expect(phone.getSnapshot().sending).toEqual({ status: 'failed', count: 2 });
  });

  it('keeps showing what was sent when the farm does not come', async () => {
    const api = newApi();
    api.pullProblem = 'failed';
    const phone = await phoneWith(api, notes(1));

    await phone.sync();

    expect(bodiesIn(phone.getSnapshot().herd)).toEqual(['Nota 0']);
    expect(phone.getSnapshot().sending).toEqual({ status: 'not-received', count: 0 });
  });

  it('sends what is recorded while it receives, right after', async () => {
    const api = newApi();
    const phone = await phoneWith(api);
    api.duringPull = () => phone.record([noteOf('No meio')]);

    await phone.sync();

    expect(bodiesIn(api.farm)).toEqual(['No meio']);
    expect(bodiesIn(phone.getSnapshot().herd)).toEqual(['No meio']);
    expect(phone.getSnapshot().sending).toEqual({ status: 'sent', count: 0 });
  });

  it('goes once more, and not once for each call, when asked many times', async () => {
    const api = newApi();
    const phone = await phoneWith(api);

    await Promise.all([phone.sync(), phone.sync(), phone.sync()]);

    expect(api.pullCount).toBe(2);
  });

  it('loses and repeats nothing with the app open in two tabs', async () => {
    const api = newApi();
    const one = await phoneWith(api, notes(60));
    const other = await openPhone(api);
    await other.record([noteOf('Da outra aba')]);

    await Promise.all([one.sync(), other.sync()]);

    expect(bodiesIn(api.farm)).toHaveLength(61);
    const reopened = await openPhone(api);
    expect(bodiesIn(reopened.getSnapshot().herd)).toHaveLength(61);
    expect(reopened.getSnapshot().sending.count).toBe(0);
  });

  it('does not let a slow tab replace a newer edit', async () => {
    withLocks();
    const api = newApi();
    const slow = Promise.withResolvers<undefined>();
    api.beforePush = () => slow.promise;
    const one = await phoneWith(api, [renameTo('Errado')]);
    const other = await openPhone(api);
    const first = one.sync();
    await vi.waitUntil(() => api.beforePush === null);
    await other.record([renameTo('Certo').operation]);

    const second = other.sync();
    await enoughToOvertake();
    slow.resolve(undefined);
    await Promise.all([first, second]);

    expect(nameOfMimosa(api)).toBe('Certo');
  });

  it('does not let a slow tab bring back an exit that was undone', async () => {
    withLocks();
    const api = newApi();
    const slow = Promise.withResolvers<undefined>();
    api.beforePush = () => slow.promise;
    const sale = saleOf(ANIMAL.mimosa);
    const one = await phoneWith(api, [{ operation: sale, animal: 'Mimosa' }]);
    const other = await openPhone(api);
    const first = one.sync();
    await vi.waitUntil(() => api.beforePush === null);
    const exitRegisteredAt = sale.registeredAt;
    await other.record([{ type: 'undoExit', data: { animalId: ANIMAL.mimosa, exitRegisteredAt } }]);

    const second = other.sync();
    await enoughToOvertake();
    slow.resolve(undefined);
    await Promise.all([first, second]);

    expect(api.farm.animals.find(({ id }) => id === ANIMAL.mimosa)?.exit).toBeNull();
  });

  it('keeps what the other tab had accepted while this one was receiving', async () => {
    const api = newApi();
    const phone = await phoneWith(api);
    api.duringPull = async () => {
      const store = new PhoneStore();
      const entry = aNote('Da outra aba');
      await store.add([entry], aSession());
      await api.push('token', [entry.operation]);
      const [queued] = (await store.load()).queue;
      await store.settle([{ seq: queued?.seq ?? 0, isApplied: true, notices: [] }]);
    };

    await phone.sync();

    expect(bodiesIn(phone.getSnapshot().herd)).toEqual(['Da outra aba']);
  });

  it('asks again when the other tab received a farm in the meantime', async () => {
    const api = newApi();
    const phone = await phoneWith(api);
    const other = await openPhone(api);
    api.duringPull = async () => {
      await api.push('token', [aNote('Do Junior').operation]);
      await other.sync();
    };

    await phone.sync();

    expect(bodiesIn(phone.getSnapshot().herd)).toEqual(['Do Junior']);
    expect(phone.getSnapshot().sending.status).toBe('sent');
  });

  describe('notices', () => {
    it('takes a refused record away and says which one, with the reason', async () => {
      const api = newApi();
      const calving = calvingOf(ANIMAL.estrela, [{ animalId: CALF_ID, name: 'Lua', earTag: null }]);
      await api.push('token', [saleOf(ANIMAL.estrela)]);
      const phone = await phoneWith(api, [calving]);

      await phone.sync();

      const { herd: shown, notices, sending } = phone.getSnapshot();
      expect(shown?.animals.some(({ id }) => id === CALF_ID)).toBe(false);
      expect(notices).toMatchObject([
        { animal: 'Estrela', code: 'AFTER_EXIT', operation: calving.operation },
      ]);
      expect(sending).toEqual({ status: 'sent', count: 0 });
    });

    it('names the calf of a refused calving in a note of the next batch', async () => {
      const api = newApi();
      await api.push('token', [saleOf(ANIMAL.estrela)]);
      const aboutTheCalf: NewEntry = {
        animal: 'Lua',
        operation: {
          id: 'note-of-the-calf',
          registeredAt: REGISTERED_AT,
          type: 'registerNote',
          data: { noteId: 'note', animalId: CALF_ID, body: 'Mamou', notedOn: '2026-12-14' },
        },
      };
      const phone = await phoneWith(api, [
        calvingOf(ANIMAL.estrela, [{ animalId: CALF_ID, name: 'Lua', earTag: null }]),
        ...notes(49),
        aboutTheCalf,
      ]);

      await phone.sync();

      expect(phone.getSnapshot().notices).toMatchObject([
        { animal: 'Estrela', code: 'AFTER_EXIT' },
        { animal: 'Lua', code: 'RECORD_NOT_FOUND' },
      ]);
    });

    it('says which twins stayed without a tag', async () => {
      const api = newApi();
      const phone = await phoneWith(api, [
        calvingOf(ANIMAL.estrela, [
          { animalId: CALF_ID, name: 'Lua', earTag: '900' },
          { animalId: newId(), name: null, earTag: '901' },
        ]),
      ]);
      const [cow, heifer] = api.farm.animals;
      api.farm = {
        ...api.farm,
        animals: api.farm.animals.map((animal) => {
          if (animal === cow) return { ...animal, earTag: '900' };
          return animal === heifer ? { ...animal, earTag: '901' } : animal;
        }),
      };

      await phone.sync();

      expect(phone.getSnapshot().notices).toMatchObject([
        { animal: 'Lua', code: 'EAR_TAG_TAKEN' },
        { animal: 'Filha da Estrela', code: 'EAR_TAG_TAKEN' },
      ]);
      expect(phone.getSnapshot().herd?.calvings.at(-1)?.id).toBe(CALVING_ID);
    });

    it('says that the tag was taken even when the first answer was lost', async () => {
      const api = newApi();
      const phone = await phoneWith(api, [
        calvingOf(ANIMAL.estrela, [{ animalId: CALF_ID, name: 'Lua', earTag: '900' }]),
      ]);
      const [cow] = api.farm.animals;
      api.farm = {
        ...api.farm,
        animals: api.farm.animals.map((animal) =>
          animal === cow ? { ...animal, earTag: '900' } : animal,
        ),
      };
      api.losesNextAnswer = true;
      await phone.sync();

      await phone.sync();

      expect(phone.getSnapshot().notices).toMatchObject([{ animal: 'Lua', code: 'EAR_TAG_TAKEN' }]);
    });

    it('calls an animal by the tag it kept when the new one is taken', async () => {
      const api = newApi();
      const [cow, other] = herd.animals;
      if (!cow || !other) throw new Error('Two animals are needed');
      const unnamed = { ...cow, name: null, earTag: '031' };
      api.farm = {
        ...herd,
        animals: [unnamed, { ...other, earTag: '040' }, ...herd.animals.slice(2)],
      };
      const phone = await phoneWith(api);
      await phone.sync();
      await new PhoneStore().add(
        [
          {
            animal: 'nº 031',
            operation: {
              id: newId(),
              registeredAt: REGISTERED_AT,
              type: 'updateAnimal',
              data: { animalId: unnamed.id, changes: { earTag: '040' } },
            },
          },
        ],
        aSession(),
      );

      await phone.sync();

      expect(phone.getSnapshot().notices).toMatchObject([
        { animal: 'nº 031', code: 'EAR_TAG_TAKEN' },
      ]);
    });

    it('has one only for the refused operation of a save', async () => {
      const api = newApi();
      await api.push('token', [saleOf(ANIMAL.estrela)]);
      const phone = await phoneWith(api, [aNote('Mancando'), calvingOf(ANIMAL.estrela, [])]);

      await phone.sync();

      expect(phone.getSnapshot().notices).toMatchObject([{ code: 'AFTER_EXIT' }]);
      expect(bodiesIn(phone.getSnapshot().herd)).toEqual(['Mancando']);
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

    it('takes a notice away for good', async () => {
      const api = newApi();
      await api.push('token', [saleOf(ANIMAL.estrela)]);
      const phone = await phoneWith(api, [calvingOf(ANIMAL.estrela, [])]);
      await phone.sync();
      const [notice] = phone.getSnapshot().notices;

      await phone.dismiss(notice?.id ?? 0);

      expect(phone.getSnapshot().notices).toEqual([]);
      expect((await openPhone(api)).getSnapshot().notices).toEqual([]);
    });
  });

  describe('how it went', () => {
    it.each([
      { problem: 'unreachable', isAsked: false, waiting: 1, status: 'waiting' },
      { problem: 'unreachable', isAsked: true, waiting: 1, status: 'failed' },
      { problem: 'failed', isAsked: false, waiting: 1, status: 'failed' },
      { problem: 'too-many-attempts', isAsked: false, waiting: 1, status: 'failed' },
      { problem: 'unauthenticated', isAsked: false, waiting: 1, status: 'signed-out' },
      { problem: 'unreachable', isAsked: false, waiting: 0, status: 'sent' },
      { problem: 'unreachable', isAsked: true, waiting: 0, status: 'not-received' },
      { problem: 'failed', isAsked: false, waiting: 0, status: 'not-received' },
      { problem: 'unauthenticated', isAsked: true, waiting: 0, status: 'signed-out' },
    ] as const)(
      'is $status with $waiting waiting, when $problem (asked: $isAsked)',
      async ({ problem, isAsked, waiting, status }) => {
        const api = newApi();
        api.problem = problem;
        const phone = await phoneWith(api, notes(waiting));

        await phone.sync({ isAsked });

        expect(phone.getSnapshot().sending).toEqual({ status, count: waiting });
      },
    );

    it('failed when the server could not process a record and then there was no internet', async () => {
      const api = newApi();
      const entries = notes(1);
      api.failsAt = entries[0]?.operation.id ?? null;
      api.pullProblem = 'unreachable';
      const phone = await phoneWith(api, entries);

      await phone.sync();

      expect(phone.getSnapshot().sending).toEqual({ status: 'failed', count: 1 });
    });

    it('is sending until it ends', async () => {
      const phone = await phoneWith(newApi(), notes(1));

      const sync = phone.sync();

      expect(phone.getSnapshot().sending).toEqual({ status: 'sending', count: 1 });
      await sync;
    });

    it('forgets the trouble when the next one works', async () => {
      const api = newApi();
      api.problem = 'failed';
      const phone = await phoneWith(api, notes(1));
      await phone.sync();
      api.problem = null;

      await phone.sync();

      expect(phone.getSnapshot().sending).toEqual({ status: 'sent', count: 0 });
    });

    it('failed when the phone could not keep the answer', async () => {
      class ReadOnlyStore extends PhoneStore {
        override settle(): Promise<void> {
          return Promise.reject(new DOMException('No space left', 'QuotaExceededError'));
        }
      }
      const api = newApi();
      await phoneWith(api, notes(1));
      const phone = await openPhone(api, new ReadOnlyStore());

      await phone.sync();

      expect(phone.getSnapshot().sending).toEqual({ status: 'failed', count: 1 });
    });
  });

  it('keeps the author of each record', async () => {
    const api = newApi();
    const phone = await phoneWith(api);

    await phone.record([noteOf('Mancando')]);
    await phone.sync();

    expect(api.farm.notes.at(-1)?.registeredBy).toBe(MEMBER.rosana);
  });
});
