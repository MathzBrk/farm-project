import { registerPregnancyLoss } from '@family-herd/domain/herd';

import type { Database } from '../../../../platform/database';
import type { OperationContext, OperationOutcome } from '../../herd.module';
import { applied, type Operation, recordingOf, rejected } from '../operation';
import { findRecord } from '../queries/find-record';
import { lockAnimalRecords } from '../queries/lock-animal-records';
import { readPregnancies } from '../queries/read-records';

export class RegisterPregnancyLoss {
  private readonly database: Database;

  constructor(database: Database) {
    this.database = database;
  }

  async execute(
    operation: Operation<'registerPregnancyLoss'>,
    context: OperationContext,
  ): Promise<OperationOutcome> {
    const { data } = operation;
    const { farmId } = context;
    return this.database.transaction(async (tx) => {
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
      const saved =
        rowCount === 1 || (await findRecord(tx, farmId, 'pregnancyLoss', data.pregnancyLossId));
      return saved ? applied() : rejected('INVALID_OPERATION');
    });
  }
}
