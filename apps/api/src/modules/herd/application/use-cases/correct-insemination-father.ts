import { correctInseminationFather } from '@family-herd/domain/herd';

import type { DatabaseAccess } from '../../../../platform/database';
import type { OperationContext, OperationOutcome } from '../../herd.module';
import { applied, type Operation, processOnce, rejected } from '../operation';
import { findRecord } from '../queries/find-record';
import { lockAnimals } from '../queries/lock-animals';
import { readInseminations } from '../queries/read-records';

export class CorrectInseminationFather {
  private readonly database: DatabaseAccess;

  constructor(database: DatabaseAccess) {
    this.database = database;
  }

  async execute(
    { id, data: { inseminationId, fatherName } }: Operation<'correctInseminationFather'>,
    { farmId }: OperationContext,
  ): Promise<OperationOutcome> {
    return this.database.transaction((tx) =>
      processOnce(tx, farmId, id, async () => {
        const found = await findRecord(tx, farmId, 'insemination', inseminationId);
        if (!found) return rejected('RECORD_NOT_FOUND');
        await lockAnimals(tx, farmId, [found.animalId]);
        const [insemination] = await readInseminations(tx, farmId, { ids: [inseminationId] });
        if (!insemination) return rejected('RECORD_NOT_FOUND');

        const corrected = correctInseminationFather(insemination, fatherName);
        await tx.query('UPDATE inseminations SET father_name = $3 WHERE farm_id = $1 AND id = $2', [
          farmId,
          inseminationId,
          corrected.fatherName,
        ]);
        return applied();
      }),
    );
  }
}
