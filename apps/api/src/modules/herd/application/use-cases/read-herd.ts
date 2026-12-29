import type { DatabaseAccess } from '../../../../platform/database';
import type { HerdModule } from '../../herd.module';
import { findFarmCoverId } from '../queries/find-farm-cover-id';
import {
  readAnimals,
  readCalvings,
  readInseminations,
  readNotes,
  readPhotos,
  readPregnancies,
  readPregnancyLosses,
  readWeanings,
} from '../queries/read-records';

export class ReadHerd {
  private readonly database: DatabaseAccess;

  constructor(database: DatabaseAccess) {
    this.database = database;
  }

  /**
   * The cover of the farm and every record that was not undone. All show the same moment, even when
   * someone records during the read. It writes nothing, so it never has to be repeated.
   */
  async execute(farmId: string): ReturnType<HerdModule['readHerd']> {
    return this.database.transaction(
      async (tx) => ({
        farmCoverId: await findFarmCoverId(tx, farmId),
        animals: await readAnimals(tx, farmId),
        photos: await readPhotos(tx, farmId),
        inseminations: await readInseminations(tx, farmId),
        pregnancies: await readPregnancies(tx, farmId),
        pregnancyLosses: await readPregnancyLosses(tx, farmId),
        calvings: await readCalvings(tx, farmId),
        weanings: await readWeanings(tx, farmId),
        notes: await readNotes(tx, farmId),
      }),
      { isolation: 'repeatable read' },
    );
  }
}
