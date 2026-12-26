import { registerInsemination } from '@family-herd/domain/herd';

import type { Database } from '../../../../platform/database';
import type { OperationContext, OperationOutcome } from '../../herd.module';
import { applied, type Operation, recordingOf, rejected } from '../operation';
import { findRecord } from '../queries/find-record';
import { lockAnimals } from '../queries/lock-animals';
import { readAnimalRecords } from '../queries/read-animal-records';

export class RegisterInsemination {
  private readonly database: Database;

  constructor(database: Database) {
    this.database = database;
  }

  async execute(
    operation: Operation<'registerInsemination'>,
    context: OperationContext,
  ): Promise<OperationOutcome> {
    const { data } = operation;
    const { farmId } = context;
    return this.database.transaction(async (tx) => {
      await lockAnimals(tx, farmId, [data.cowId]);
      if (await findRecord(tx, farmId, 'insemination', data.inseminationId)) return applied();

      const cow = await readAnimalRecords(tx, farmId, data.cowId);
      if (!cow) return rejected('RECORD_NOT_FOUND');
      const insemination = registerInsemination(cow, data, recordingOf(operation, context));
      if (!insemination.ok) return rejected(insemination.error);

      const { rowCount } = await tx.query(
        `INSERT INTO inseminations (farm_id, id, animal_id, father_name, occurred_on, registered_by, registered_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (id) DO NOTHING`,
        [
          farmId,
          insemination.value.id,
          insemination.value.cowId,
          insemination.value.fatherName,
          insemination.value.occurredOn,
          insemination.value.registeredBy,
          insemination.value.registeredAt,
        ],
      );
      const saved =
        rowCount === 1 || (await findRecord(tx, farmId, 'insemination', data.inseminationId));
      return saved ? applied() : rejected('INVALID_OPERATION');
    });
  }
}
