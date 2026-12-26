import type { PullResponse } from '../src/sync/index';

/** A readable UUIDv7 for tests: `uuid(1)` and `uuid(2)` are different records. */
export const uuid = (n: number) => `01900000-0000-7000-8000-${String(n).padStart(12, '0')}`;

const MARIA = uuid(2);
const COW = uuid(10);
const CALF = uuid(11);
const FIRST_INSEMINATION = uuid(20);
const SECOND_INSEMINATION = uuid(21);
const CALVING = uuid(40);

const registration = { registeredBy: MARIA, registeredAt: '2026-12-01T12:00:00.000Z' };
const unknown = { earTag: null, breed: null, fatherName: null, coverPhotoId: null, exit: null };

/** A cow that calved in 2025 and is pregnant again, with one record of each kind. */
export const farm: PullResponse = {
  farm: { id: uuid(1), name: 'Sítio da Serra' },
  members: [{ id: MARIA, name: 'Maria' }],
  animals: [
    {
      ...unknown,
      ...registration,
      id: COW,
      name: 'Mimosa',
      sex: 'F',
      bornOn: null,
      motherId: null,
      calvingId: null,
    },
    {
      ...unknown,
      ...registration,
      id: CALF,
      name: null,
      sex: 'M',
      bornOn: '2025-10-10',
      motherId: COW,
      calvingId: CALVING,
      exit: {
        ...registration,
        reason: 'sold',
        leftOn: '2026-11-30',
        salePriceInCents: 250_000,
        buyer: null,
      },
    },
  ],
  photos: [
    { ...registration, id: uuid(50), animalId: COW, takenOn: '2026-01-01', uploadedAt: null },
  ],
  inseminations: [
    {
      ...registration,
      id: FIRST_INSEMINATION,
      cowId: COW,
      fatherName: 'Trovão',
      occurredOn: '2024-12-29',
    },
    {
      ...registration,
      id: SECOND_INSEMINATION,
      cowId: COW,
      fatherName: null,
      occurredOn: '2026-03-20',
    },
  ],
  pregnancies: [
    {
      ...registration,
      id: uuid(31),
      cowId: COW,
      inseminationId: SECOND_INSEMINATION,
      confirmedOn: '2026-05-20',
    },
  ],
  pregnancyLosses: [],
  calvings: [
    {
      ...registration,
      id: CALVING,
      cowId: COW,
      inseminationId: FIRST_INSEMINATION,
      occurredOn: '2025-10-10',
      stillbornCount: 0,
    },
  ],
  weanings: [{ ...registration, id: uuid(60), calfId: CALF, occurredOn: '2026-05-10' }],
  notes: [
    { ...registration, id: uuid(70), animalId: COW, body: 'Vacinada', notedOn: '2026-06-01' },
  ],
};
