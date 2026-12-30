import type {
  PullResponse,
  RejectionCode,
  SyncOperation,
  WarningCode,
} from '@family-herd/contracts/sync';
import type { LocalDate } from '@family-herd/domain/herd';
import { Router } from 'express';

import type { DatabaseAccess } from '../../platform/database';
import { R2_VARIABLES, type R2Settings } from '../../platform/env';
import type { Session } from '../../platform/session';
import { ConfirmFarmCoverUpload } from './application/use-cases/confirm-farm-cover-upload';
import { ConfirmPhotoUpload } from './application/use-cases/confirm-photo-upload';
import { CorrectEventDate } from './application/use-cases/correct-event-date';
import { CorrectInseminationFather } from './application/use-cases/correct-insemination-father';
import { ReadHerd } from './application/use-cases/read-herd';
import { ReadPhotoUrls } from './application/use-cases/read-photo-urls';
import { RegisterAnimal } from './application/use-cases/register-animal';
import { RegisterCalving } from './application/use-cases/register-calving';
import { RegisterExit } from './application/use-cases/register-exit';
import { RegisterInsemination } from './application/use-cases/register-insemination';
import { RegisterNote } from './application/use-cases/register-note';
import { RegisterPhoto } from './application/use-cases/register-photo';
import { RegisterPregnancy } from './application/use-cases/register-pregnancy';
import { RegisterPregnancyLoss } from './application/use-cases/register-pregnancy-loss';
import { RegisterWeaning } from './application/use-cases/register-weaning';
import { RenameFarm } from './application/use-cases/rename-farm';
import { RequestFarmCoverUpload } from './application/use-cases/request-farm-cover-upload';
import { RequestPhotoUpload } from './application/use-cases/request-photo-upload';
import { SetCoverPhoto } from './application/use-cases/set-cover-photo';
import { UndoExit } from './application/use-cases/undo-exit';
import { UpdateAnimal } from './application/use-cases/update-animal';
import { UpdateNote } from './application/use-cases/update-note';
import { VoidRecord } from './application/use-cases/void-record';
import { createFarmCoverRouter } from './http/farm-cover.router';
import { createPhotoRouter } from './http/photo.router';
import { R2PhotoStorage } from './infrastructure/r2-photo-storage';

/** The author and the farm come from the session; `today` is the UTC date. */
export type OperationContext = Session & { today: LocalDate };

export type OperationOutcome =
  | { status: 'applied'; warnings: { code: WarningCode; animalId: string }[] }
  | { status: 'rejected'; code: RejectionCode };

/** One use case per operation. A missing one does not compile. */
type OperationHandlers = {
  readonly [T in SyncOperation['type']]: (
    operation: Extract<SyncOperation, { type: T }>,
    context: OperationContext,
  ) => Promise<OperationOutcome>;
};

/** What the herd module offers to `routes.ts` and to the sync. */
export type HerdModule = {
  /** Photo files and the diary search: what cannot wait in the phone's queue. */
  router: Router;
  operations: OperationHandlers;
  /** The cover of the farm and every record that was not undone. */
  readHerd: (farmId: string) => Promise<Omit<PullResponse, 'farm' | 'members'>>;
};

type Deps = {
  database: DatabaseAccess;
  /** Without it, only the photo files do not work. */
  r2?: R2Settings | undefined;
};

type UseCase<T> = {
  execute: (operation: T, context: OperationContext) => Promise<OperationOutcome>;
};

const handler =
  <T>(useCase: UseCase<T>): UseCase<T>['execute'] =>
  (operation, context) =>
    useCase.execute(operation, context);

function photoRouter(database: DatabaseAccess, r2: R2Settings | undefined): Router {
  if (!r2) {
    // Not a 404, which tells the phone that the photo was never registered.
    return Router().use('/herd/photos', () => {
      throw new Error(`Photos are off: set ${R2_VARIABLES.join(', ')}`);
    });
  }
  const storage = new R2PhotoStorage(r2);
  return Router().use(
    createPhotoRouter({
      requestPhotoUpload: new RequestPhotoUpload(database, storage),
      confirmPhotoUpload: new ConfirmPhotoUpload(database, storage),
      readPhotoUrls: new ReadPhotoUrls(database, storage),
    }),
    createFarmCoverRouter({
      requestFarmCoverUpload: new RequestFarmCoverUpload(database, storage),
      confirmFarmCoverUpload: new ConfirmFarmCoverUpload(database, storage),
    }),
  );
}

export function createHerdModule({ database, r2 }: Deps): HerdModule {
  const readHerd = new ReadHerd(database);
  return {
    router: photoRouter(database, r2),
    operations: {
      registerAnimal: handler(new RegisterAnimal(database)),
      updateAnimal: handler(new UpdateAnimal(database)),
      registerExit: handler(new RegisterExit(database)),
      undoExit: handler(new UndoExit(database)),
      registerInsemination: handler(new RegisterInsemination(database)),
      registerPregnancy: handler(new RegisterPregnancy(database)),
      registerPregnancyLoss: handler(new RegisterPregnancyLoss(database)),
      registerCalving: handler(new RegisterCalving(database)),
      registerWeaning: handler(new RegisterWeaning(database)),
      correctEventDate: handler(new CorrectEventDate(database)),
      correctInseminationFather: handler(new CorrectInseminationFather(database)),
      registerPhoto: handler(new RegisterPhoto(database)),
      setCoverPhoto: handler(new SetCoverPhoto(database)),
      registerNote: handler(new RegisterNote(database)),
      updateNote: handler(new UpdateNote(database)),
      voidRecord: handler(new VoidRecord(database)),
      renameFarm: handler(new RenameFarm(database)),
    },
    readHerd: (farmId) => readHerd.execute(farmId),
  };
}
