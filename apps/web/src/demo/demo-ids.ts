import { sampleId } from '@/mock/sample-ids';

export const PERSON = {
  cida: sampleId(1, 1),
  zeCarlos: sampleId(1, 2),
  luana: sampleId(1, 3),
} as const;

export const FARM_ID = sampleId(2, 1);

export const ANIMAL = {
  estrela: sampleId(3, 1),
  flor: sampleId(3, 2),
  jandaia: sampleId(3, 3),
  morena: sampleId(3, 4),
  boneca: sampleId(3, 5),
  mimosa: sampleId(3, 6),
  pintada: sampleId(3, 7),
  pingo: sampleId(3, 8),
  fumaca: sampleId(3, 9),
  estrela31: sampleId(3, 10),
  princesa: sampleId(3, 11),
  cigana: sampleId(3, 12),
  sereno: sampleId(3, 13),
  lua: sampleId(3, 14),
  malhada: sampleId(3, 15),
  trovao: sampleId(3, 16),
} as const;

export const CALVING = {
  mimosa: sampleId(4, 401),
  stillborn: sampleId(4, 402),
  estrela: sampleId(4, 403),
  fumaca: sampleId(4, 404),
  sereno: sampleId(4, 405),
  twins: sampleId(4, 406),
} as const;

export const inseminationId = (index: number) => sampleId(4, 100 + index);
export const pregnancyId = (index: number) => sampleId(4, 200 + index);
export const lossId = (index: number) => sampleId(4, 300 + index);
export const weaningId = (index: number) => sampleId(4, 500 + index);
export const photoId = (index: number) => sampleId(5, index);
export const noteId = (index: number) => sampleId(6, index);
