import type { PullResponse } from '@family-herd/contracts/sync';
import {
  type Animal,
  type AnimalRecords,
  correctInseminationFather,
  type HerdErrorCode,
  type Recording,
  registerAnimal,
  registerCalving,
  registerExit,
  registerInsemination,
  registerNote,
  registerPhoto,
  registerPregnancy,
  registerPregnancyLoss,
  registerWeaning,
  type Result,
  setCoverPhoto,
  undoExit,
  undoRecord,
  updateAnimal,
} from '@family-herd/domain/herd';

import { recordsOf } from '@/herd/animal-records';
import { ownerOfTag } from '@/herd/ear-tag';
import type { HerdOperation, OperationData } from '@/herd/operations';

type Outcome = Result<PullResponse, HerdErrorCode>;

type Recorders = {
  readonly [T in keyof OperationData]: (
    herd: PullResponse,
    data: OperationData[T],
    recording: Recording,
  ) => Outcome;
};

/** The herd after these operations, each one seeing the one before it, or why one was refused. */
export function recordAll(
  herd: PullResponse,
  operations: readonly HerdOperation[],
  recording: Recording,
): Outcome {
  return operations.reduce<Outcome>(
    (outcome, operation) => (outcome.ok ? recordOne(outcome.value, operation, recording) : outcome),
    { ok: true, value: herd },
  );
}

const recordOne = <T extends keyof OperationData>(
  herd: PullResponse,
  { type, data }: HerdOperation<T>,
  recording: Recording,
): Outcome => RECORDERS[type](herd, data, recording);

// Each one calls the function of the domain and puts the new record in the herd.
const RECORDERS: Recorders = {
  registerAnimal: (herd, data, recording) => {
    const mother = findById(herd.animals, data.motherId);
    const calving = findById(herd.calvings, data.calvingId);
    if (data.motherId !== null && !mother) return NOT_FOUND;
    if (data.calvingId !== null && !calving) return NOT_FOUND;
    return withRecord(registerAnimal(data, { mother, calving }, recording), (animal) => ({
      ...herd,
      animals: [...herd.animals, withFreeTag(herd, animal)],
    }));
  },
  updateAnimal: (herd, { animalId, changes }, { today }) =>
    withAnimal(herd, animalId, (records) => {
      const { earTag } = records.animal;
      const motherId = changes.motherId === undefined ? records.animal.motherId : changes.motherId;
      const mother = findById(herd.animals, motherId);
      if (motherId !== null && !mother) return NOT_FOUND;
      return withRecord(updateAnimal(records, changes, { mother, today }), (animal) =>
        replaceAnimal(herd, withFreeTag(herd, animal, earTag)),
      );
    }),
  registerExit: (herd, data, recording) =>
    withAnimal(herd, data.animalId, (records) =>
      withRecord(registerExit(records, data, recording), (animal) => replaceAnimal(herd, animal)),
    ),
  undoExit: (herd, { animalId, exitRegisteredAt }) =>
    withAnimal(herd, animalId, ({ animal }) => {
      // As in the server: an undo that arrives late leaves a newer exit alone.
      const isAnotherExit =
        exitRegisteredAt !== undefined && animal.exit?.registeredAt !== exitRegisteredAt;
      if (isAnotherExit) return done(herd);
      return done(replaceAnimal(herd, withFreeTag(herd, undoExit(animal))));
    }),
  registerInsemination: (herd, data, recording) =>
    withAnimal(herd, data.cowId, (cow) =>
      withRecord(registerInsemination(cow, data, recording), (insemination) => ({
        ...herd,
        inseminations: [...herd.inseminations, insemination],
      })),
    ),
  registerPregnancy: (herd, data, recording) =>
    withAnimal(herd, data.cowId, (cow) => {
      const insemination = findById(herd.inseminations, data.inseminationId);
      if (!insemination) return NOT_FOUND;
      return withRecord(registerPregnancy(cow, insemination, data, recording), (pregnancy) => ({
        ...herd,
        pregnancies: [...herd.pregnancies, pregnancy],
      }));
    }),
  registerPregnancyLoss: (herd, data, recording) =>
    withAnimal(herd, data.cowId, (cow) => {
      const pregnancy = findById(herd.pregnancies, data.pregnancyId);
      if (!pregnancy) return NOT_FOUND;
      return withRecord(registerPregnancyLoss(cow, pregnancy, data, recording), (loss) => ({
        ...herd,
        pregnancyLosses: [...herd.pregnancyLosses, loss],
      }));
    }),
  registerCalving: (herd, data, recording) =>
    withAnimal(herd, data.cowId, (cow) => {
      const insemination = findById(herd.inseminations, data.inseminationId);
      if (data.inseminationId !== null && !insemination) return NOT_FOUND;
      return withRecord(
        registerCalving(cow, insemination, data, recording),
        ({ calving, calves }) =>
          calves.reduce<PullResponse>(
            (after, calf) => ({ ...after, animals: [...after.animals, withFreeTag(after, calf)] }),
            { ...herd, calvings: [...herd.calvings, calving] },
          ),
      );
    }),
  registerWeaning: (herd, data, recording) =>
    withAnimal(herd, data.calfId, (calf) =>
      withRecord(registerWeaning(calf, data, recording), (weaning) => ({
        ...herd,
        weanings: [...herd.weanings, weaning],
      })),
    ),
  correctInseminationFather: (herd, { inseminationId, fatherName }) => {
    const insemination = findById(herd.inseminations, inseminationId);
    if (!insemination) return NOT_FOUND;
    const corrected = correctInseminationFather(insemination, fatherName);
    return done({
      ...herd,
      inseminations: herd.inseminations.map((other) =>
        other.id === inseminationId ? corrected : other,
      ),
    });
  },
  registerPhoto: (herd, data, recording) =>
    withAnimal(herd, data.animalId, () =>
      withRecord(registerPhoto(data, recording), (photo) => ({
        ...herd,
        photos: [...herd.photos, photo],
      })),
    ),
  setCoverPhoto: (herd, { animalId, photoId }) =>
    withAnimal(herd, animalId, (records) =>
      withRecord(setCoverPhoto(records, photoId), (animal) => replaceAnimal(herd, animal)),
    ),
  voidRecord: (herd, { recordType, recordId }) => {
    const record = findById(herd.photos, recordId);
    if (!record) return NOT_FOUND;
    return withRecord(undoRecord({ recordType, record }), () => ({
      ...herd,
      photos: herd.photos.filter(({ id }) => id !== recordId),
    }));
  },
  registerNote: (herd, data, recording) =>
    withAnimal(herd, data.animalId, () =>
      withRecord(registerNote(data, recording), (note) => ({
        ...herd,
        notes: [...herd.notes, note],
      })),
    ),
  renameFarm: (herd, { name }) => done({ ...herd, farm: { ...herd.farm, name } }),
};

const done = (herd: PullResponse): Outcome => ({ ok: true, value: herd });
const NOT_FOUND: Outcome = { ok: false, error: 'RECORD_NOT_FOUND' };

const withRecord = <T>(
  result: Result<T, HerdErrorCode>,
  put: (record: T) => PullResponse,
): Outcome => (result.ok ? done(put(result.value)) : result);

function withAnimal(
  herd: PullResponse,
  animalId: string,
  record: (records: AnimalRecords) => Outcome,
): Outcome {
  const records = recordsOf(herd, animalId);
  return records ? record(records) : NOT_FOUND;
}

const findById = <T extends { readonly id: string }>(records: readonly T[], id: string | null) =>
  records.find((record) => record.id === id) ?? null;

/** A tag that another animal on the farm uses is not saved. The animal keeps the one it had. */
function withFreeTag(herd: PullResponse, animal: Animal, before: string | null = null): Animal {
  const others = herd.animals.filter(({ id }) => id !== animal.id);
  const isTaken = animal.earTag !== null && ownerOfTag(others, animal.earTag) !== null;
  return isTaken ? { ...animal, earTag: before } : animal;
}

const replaceAnimal = (herd: PullResponse, animal: Animal): PullResponse => ({
  ...herd,
  animals: herd.animals.map((other) => (other.id === animal.id ? animal : other)),
});
