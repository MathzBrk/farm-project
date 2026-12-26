import { registerPregnancy } from '@family-herd/domain/herd';

import type { Database } from '../../../../platform/database';
import type { OperationContext, OperationOutcome } from '../../herd.module';
import { applied, type Operation, recordingOf, rejected } from '../operation';
import { findRecord } from '../queries/find-record';
import { lockAnimalRecords } from '../queries/lock-animal-records';
import { readInseminations } from '../queries/read-records';

export class RegisterPregnancy {
  private readonly database: Database;

  constructor(database: Database) {
    this.database = database;
  }

  async execute(
    operation: Operation<'registerPregnancy'>,
    context: OperationContext,
  ): Promise<OperationOutcome> {
    const { data } = operation;
    const { farmId } = context;
    return this.database.transaction(async (tx) => {
      const cow = await lockAnimalRecords(tx, farmId, data.cowId);
      if (await findRecord(tx, farmId, 'pregnancy', data.pregnancyId)) return applied();

      const [insemination] = await readInseminations(tx, farmId, { ids: [data.inseminationId] });
      if (!cow || !insemination) return rejected('RECORD_NOT_FOUND');
      const pregnancy = registerPregnancy(cow, insemination, data, recordingOf(operation, context));
      if (!pregnancy.ok) return rejected(pregnancy.error);

      const { rowCount } = await tx.query(
        `INSERT INTO pregnancies (farm_id, id, animal_id, insemination_id, confirmed_on, registered_by,
           registered_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (id) DO NOTHING`,
        [
          farmId,
          pregnancy.value.id,
          pregnancy.value.cowId,
          pregnancy.value.inseminationId,
          pregnancy.value.confirmedOn,
          pregnancy.value.registeredBy,
          pregnancy.value.registeredAt,
        ],
      );
      const saved = rowCount === 1 || (await findRecord(tx, farmId, 'pregnancy', data.pregnancyId));
      return saved ? applied() : rejected('INVALID_OPERATION');
    });
  }
}
