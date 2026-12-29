import { randomUUID } from 'node:crypto';

import type { PullResponse } from '@family-herd/contracts/sync';

import type { AccessModule } from '../access/access.module';
import type { HerdModule } from '../herd/herd.module';

type Read<T extends (farmId: string) => Promise<unknown>> = Awaited<ReturnType<T>>;
type Herd = Read<HerdModule['readHerd']>;
type Farm = Read<AccessModule['readFarm']>;

/** Stands in for the access and herd modules: keeps the data of each farm in memory. */
export class FakeFarms {
  /** The animal that someone who has just joined records when the herd is read. */
  newcomer: { member: Farm['members'][number]; animal: Herd['animals'][number] } | undefined;
  private readonly farms: ReadonlyMap<string, { access: Farm; herd: Herd }>;

  constructor(...farms: PullResponse[]) {
    this.farms = new Map(
      farms.map(({ farm, members, ...herd }) => [farm.id, { access: { farm, members }, herd }]),
    );
  }

  readonly readHerd: HerdModule['readHerd'] = async (farmId) => {
    const { access, herd } = this.find(farmId);
    // Takes a while, so a farm read at the same time would miss the newcomer.
    await new Promise((resolve) => setImmediate(resolve));
    if (!this.newcomer) return herd;
    access.members.push(this.newcomer.member);
    return { ...herd, animals: [...herd.animals, this.newcomer.animal] };
  };

  readonly readFarm: AccessModule['readFarm'] = (farmId) => {
    const { farm, members } = this.find(farmId).access;
    return Promise.resolve({ farm, members: [...members] });
  };

  private find(farmId: string) {
    const data = this.farms.get(farmId);
    if (!data) throw new Error('Unknown farm');
    return data;
  }
}

export function anAnimal(registeredBy: string): Herd['animals'][number] {
  return {
    id: randomUUID(),
    name: 'Mimosa',
    earTag: null,
    sex: 'F',
    breed: null,
    bornOn: null,
    motherId: null,
    calvingId: null,
    fatherName: null,
    coverPhotoId: null,
    exit: null,
    registeredBy,
    registeredAt: '2026-12-01T12:00:00.000Z',
  };
}

/** A farm with one member, a cover and one record of each kind. */
export function aFarm(name: string): PullResponse {
  const member = { id: randomUUID(), name: 'Maria' };
  const cow = anAnimal(member.id);
  const registration = { registeredBy: member.id, registeredAt: '2026-12-01T12:00:00.000Z' };
  const event = { ...registration, cowId: cow.id, occurredOn: '2026-01-10' };
  const inseminationId = randomUUID();
  const pregnancyId = randomUUID();
  return {
    farm: { id: randomUUID(), name },
    members: [member],
    farmCoverId: randomUUID(),
    animals: [cow],
    photos: [
      {
        ...registration,
        id: randomUUID(),
        animalId: cow.id,
        takenOn: '2026-01-10',
        uploadedAt: null,
      },
    ],
    inseminations: [{ ...event, id: inseminationId, fatherName: null }],
    pregnancies: [
      {
        ...registration,
        id: pregnancyId,
        cowId: cow.id,
        inseminationId,
        confirmedOn: '2026-03-10',
      },
    ],
    pregnancyLosses: [{ ...event, id: randomUUID(), pregnancyId }],
    calvings: [{ ...event, id: randomUUID(), inseminationId: null, stillbornCount: 0 }],
    weanings: [{ ...registration, id: randomUUID(), calfId: cow.id, occurredOn: '2026-01-10' }],
    notes: [
      {
        ...registration,
        id: randomUUID(),
        animalId: null,
        body: 'Choveu',
        notedOn: '2026-01-10',
      },
    ],
  };
}
