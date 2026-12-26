import { registerWeaning } from '@family-herd/domain/herd';

import type { Database } from '../../../../platform/database';
import type { OperationContext, OperationOutcome } from '../../herd.module';
import { applied, type Operation, recordingOf, rejected } from '../operation';
import { findRecord } from '../queries/find-record';
import { lockAnimalRecords } from '../queries/lock-animal-records';

export class RegisterWeaning {
  private readonly database: Database;

  constructor(database: Database) {
    this.database = database;
  }

  async execute(
    operation: Operation<'registerWeaning'>,
    context: OperationContext,
  ): Promise<OperationOutcome> {
    const { data } = operation;
    const { farmId } = context;
    return this.database.transaction(async (tx) => {
      const calf = await lockAnimalRecords(tx, farmId, data.calfId);
      if (await findRecord(tx, farmId, 'weaning', data.weaningId)) return applied();

      if (!calf) return rejected('RECORD_NOT_FOUND');
      const weaning = registerWeaning(calf, data, recordingOf(operation, context));
      if (!weaning.ok) return rejected(weaning.error);

      const { rowCount } = await tx.query(
        `INSERT INTO weanings (farm_id, id, calf_id, occurred_on, registered_by, registered_at)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (id) DO NOTHING`,
        [
          farmId,
          weaning.value.id,
          weaning.value.calfId,
          weaning.value.occurredOn,
          weaning.value.registeredBy,
          weaning.value.registeredAt,
        ],
      );
      const saved = rowCount === 1 || (await findRecord(tx, farmId, 'weaning', data.weaningId));
      return saved ? applied() : rejected('INVALID_OPERATION');
    });
  }
}
