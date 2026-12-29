import { type CalvingWithCalves, registerCalving } from '@family-herd/domain/herd';

import type { Database, DatabaseAccess } from '../../../../platform/database';
import type { OperationContext, OperationOutcome } from '../../herd.module';
import {
  applied,
  type Operation,
  processOnce,
  recordingOf,
  rejected,
  type Warnings,
} from '../operation';
import { findRecord, unsavedOutcome } from '../queries/find-record';
import { insertAnimal } from '../queries/insert-animal';
import { lockAnimalRecords } from '../queries/lock-animal-records';
import { readInseminations } from '../queries/read-records';

export class RegisterCalving {
  private readonly database: DatabaseAccess;

  constructor(database: DatabaseAccess) {
    this.database = database;
  }

  async execute(
    operation: Operation<'registerCalving'>,
    context: OperationContext,
  ): Promise<OperationOutcome> {
    const { data } = operation;
    const { farmId } = context;
    return this.database.transaction((tx) =>
      processOnce(tx, farmId, operation.id, async () => {
        const cow = await lockAnimalRecords(tx, farmId, data.cowId);
        if (await findRecord(tx, farmId, 'calving', data.calvingId)) return applied();

        const [insemination = null] = data.inseminationId
          ? await readInseminations(tx, farmId, { ids: [data.inseminationId] })
          : [];
        const inseminationMissing = data.inseminationId !== null && !insemination;
        if (!cow || inseminationMissing) return rejected('RECORD_NOT_FOUND');
        const birth = registerCalving(cow, insemination, data, recordingOf(operation, context));
        if (!birth.ok) return rejected(birth.error);

        // An id already in use may appear only at the last calf: then none of them stays.
        await tx.query('SAVEPOINT calving');
        const warnings = await insertBirth(tx, farmId, birth.value);
        if (warnings) return applied(warnings);
        await tx.query('ROLLBACK TO SAVEPOINT calving');
        return unsavedOutcome(tx, farmId, 'calving', data.calvingId);
      }),
    );
  }
}

/** Null when the id of the calving or of a calf is already in use; some may have been saved. */
async function insertBirth(
  tx: Pick<Database, 'query'>,
  farmId: string,
  { calving, calves }: CalvingWithCalves,
): Promise<Warnings | null> {
  const { rowCount } = await tx.query(
    `INSERT INTO calvings (farm_id, id, animal_id, insemination_id, occurred_on, stillborn_count,
       registered_by, registered_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     ON CONFLICT (id) DO NOTHING`,
    [
      farmId,
      calving.id,
      calving.cowId,
      calving.inseminationId,
      calving.occurredOn,
      calving.stillbornCount,
      calving.registeredBy,
      calving.registeredAt,
    ],
  );
  if (rowCount !== 1) return null;

  const warnings: Warnings = [];
  for (const calf of calves) {
    const calfWarnings = await insertAnimal(tx, farmId, calf);
    if (!calfWarnings) return null;
    warnings.push(...calfWarnings);
  }
  return warnings;
}
