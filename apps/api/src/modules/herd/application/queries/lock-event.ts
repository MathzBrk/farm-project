import type { AnimalRecords, DatedTarget } from '@family-herd/domain/herd';

import type { Database } from '../../../../platform/database';
import { findRecord } from './find-record';
import { lockAnimalRecords } from './lock-animal-records';

/**
 * Locks the animal an event is about, and the calves of a calving, then reads the event with
 * the records it must agree with. Null when it does not exist on this farm or was undone.
 */
export async function lockEvent(
  tx: Pick<Database, 'query'>,
  farmId: string,
  recordType: DatedTarget['recordType'],
  recordId: string,
): Promise<DatedTarget | null> {
  const found = await findRecord(tx, farmId, recordType, recordId);
  const animal = found && (await lockAnimalRecords(tx, farmId, found.animalId));
  if (!animal) return null;
  const event = eventsOf(animal).find(
    (candidate) => candidate.recordType === recordType && candidate.record.id === recordId,
  );
  if (!event) return null;
  if (event.recordType !== 'calving') return event;

  const calves: AnimalRecords[] = [];
  for (const { animal: calf } of animal.offspring) {
    if (calf.calvingId !== recordId) continue;
    const records = await lockAnimalRecords(tx, farmId, calf.id);
    if (records) calves.push(records);
  }
  return { ...event, calves };
}

/** The calves of each calving are left empty: they have not been locked yet. */
const eventsOf = (animal: AnimalRecords): DatedTarget[] => [
  ...animal.inseminations.map((record) => ({
    recordType: 'insemination' as const,
    record,
    cow: animal,
  })),
  ...animal.pregnancies.map((record) => ({
    recordType: 'pregnancy' as const,
    record,
    cow: animal,
  })),
  ...animal.pregnancyLosses.map((record) => ({
    recordType: 'pregnancyLoss' as const,
    record,
    cow: animal,
  })),
  ...animal.calvings.map((record) => ({
    recordType: 'calving' as const,
    record,
    cow: animal,
    calves: [],
  })),
  ...(animal.weaning
    ? [{ recordType: 'weaning' as const, record: animal.weaning, calf: animal }]
    : []),
];
