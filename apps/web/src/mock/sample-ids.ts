/** Fixed ids, so the address of a sample animal is always the same. */
export const sampleId = (group: number, index: number) =>
  `${String(group).padStart(8, '0')}-0000-4000-8000-${String(index).padStart(12, '0')}`;

export const MEMBER = {
  rosana: sampleId(1, 1),
  junior: sampleId(1, 2),
  matheus: sampleId(1, 3),
} as const;

export const FARM_ID = sampleId(2, 1);

export const ANIMAL = {
  estrela: sampleId(3, 1),
  estrela31: sampleId(3, 2),
  mimosa: sampleId(3, 3),
  boneca: sampleId(3, 4),
  pintada: sampleId(3, 5),
  fumaca: sampleId(3, 6),
  malhada: sampleId(3, 7),
  flor: sampleId(3, 8),
  jandaia: sampleId(3, 9),
  cigana: sampleId(3, 10),
  princesa: sampleId(3, 11),
  morena: sampleId(3, 12),
} as const;

export const eventId = (index: number) => sampleId(4, index);
export const photoId = (index: number) => sampleId(5, index);
export const noteId = (index: number) => sampleId(6, index);
