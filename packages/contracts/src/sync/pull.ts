import { z } from 'zod';

import { id } from './fields';
import {
  animal,
  animalPhoto,
  calving,
  insemination,
  note,
  pregnancy,
  pregnancyLoss,
  weaning,
} from './records';

const named = z.object({ id, name: z.string() });

/**
 * `GET /api/sync/pull`: the whole farm. Undone records are left out, so a record that is
 * missing here no longer exists.
 */
export const pullResponseSchema = z.object({
  farm: named,
  /** The people who can be the author of a record. */
  members: z.array(named),
  /** The photo of the farm. Null: the picture of the app. Missing in what an older API sent. */
  farmCoverId: id.nullable().optional(),
  animals: z.array(animal),
  photos: z.array(animalPhoto),
  inseminations: z.array(insemination),
  pregnancies: z.array(pregnancy),
  pregnancyLosses: z.array(pregnancyLoss),
  calvings: z.array(calving),
  weanings: z.array(weaning),
  notes: z.array(note),
});

export type PullResponse = z.infer<typeof pullResponseSchema>;
