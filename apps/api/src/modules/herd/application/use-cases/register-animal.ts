import { type Parents, registerAnimal } from '@family-herd/domain/herd';

import type { Database } from '../../../../platform/database';
import type { OperationContext, OperationOutcome } from '../../herd.module';
import { applied, type Operation, recordingOf, rejected } from '../operation';
import { findRecord } from '../queries/find-record';
import { insertAnimal } from '../queries/insert-animal';
import { lockAnimals } from '../queries/lock-animals';
import { readAnimals, readCalvings } from '../queries/read-records';

export class RegisterAnimal {
  private readonly database: Database;

  constructor(database: Database) {
    this.database = database;
  }

  async execute(
    operation: Operation<'registerAnimal'>,
    context: OperationContext,
  ): Promise<OperationOutcome> {
    const { data } = operation;
    const { farmId } = context;
    return this.database.transaction(async (tx) => {
      if (data.motherId) await lockAnimals(tx, farmId, [data.motherId]);
      if (await findRecord(tx, farmId, 'animal', data.animalId)) return applied();

      const parents = await readParents(tx, farmId, data);
      if (!parents) return rejected('RECORD_NOT_FOUND');
      const animal = registerAnimal(data, parents, recordingOf(operation, context));
      if (!animal.ok) return rejected(animal.error);

      const warnings = await insertAnimal(tx, farmId, animal.value);
      if (warnings) return applied(warnings);
      // The same operation may have been saved by another request while this one waited.
      const saved = await findRecord(tx, farmId, 'animal', data.animalId);
      return saved ? applied() : rejected('INVALID_OPERATION');
    });
  }
}

/** Null when the mother or the calving given does not exist. */
async function readParents(
  tx: Pick<Database, 'query'>,
  farmId: string,
  { motherId, calvingId }: Operation<'registerAnimal'>['data'],
): Promise<Parents | null> {
  const [mother = null] = motherId ? await readAnimals(tx, farmId, { ids: [motherId] }) : [];
  const [calving = null] = calvingId ? await readCalvings(tx, farmId, { ids: [calvingId] }) : [];
  if (motherId !== null && !mother) return null;
  if (calvingId !== null && !calving) return null;
  return { mother, calving };
}
