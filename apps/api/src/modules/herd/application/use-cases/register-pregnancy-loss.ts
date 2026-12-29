import { registerPregnancyLoss } from '@family-herd/domain/herd';

import type { DatabaseAccess } from '../../../../platform/database';
import type { OperationContext, OperationOutcome } from '../../herd.module';
import { applied, type Operation, processOnce, recordingOf, rejected } from '../operation';
import { findRecord, unsavedOutcome } from '../queries/find-record';
import { lockAnimalRecords } from '../queries/lock-animal-records';
import { readPregnancies } from '../queries/read-records';

export class RegisterPregnancyLoss {
  private readonly database: DatabaseAccess;

  constructor(database: DatabaseAccess) {
    this.database = database;
  }

  async execute(
    operation: Operation<'registerPregnancyLoss'>,
    context: OperationContext,
  ): Promise<OperationOutcome> {
    const { data } = operation;
    const { farmId } = context;
    return this.database.transaction((tx) =>
      processOnce(tx, farmId, operation.id, async () => {
        const cow = await lockAnimalRecords(tx, farmId, data.cowId);
        if (await findRecord(tx, farmId, 'pregnancyLoss', data.pregnancyLossId)) return applied();

        const [pregnancy] = await readPregnancies(tx, farmId, { ids: [data.pregnancyId] });
        if (!cow || !pregnancy) return rejected('RECORD_NOT_FOUND');
        const pregnancyLoss = registerPregnancyLoss(
          cow,
          pregnancy,
          data,
          recordingOf(operation, context),
        );
        if (!pregnancyLoss.ok) return rejected(pregnancyLoss.error);

        const { rowCount } = await tx.query(
          `INSERT INTO pregnancy_losses (farm_id, id, animal_id, pregnancy_id, occurred_on, registered_by,
             registered_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7)
           ON CONFLICT (id) DO NOTHING`,
          [
            farmId,
            pregnancyLoss.value.id,
            pregnancyLoss.value.cowId,
            pregnancyLoss.value.pregnancyId,
            pregnancyLoss.value.occurredOn,
            pregnancyLoss.value.registeredBy,
            pregnancyLoss.value.registeredAt,
          ],
        );
        return rowCount === 1
          ? applied()
          : unsavedOutcome(tx, farmId, 'pregnancyLoss', data.pregnancyLossId);
      }),
    );
  }
}
