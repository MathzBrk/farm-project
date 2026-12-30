import type { LocalDate } from '@family-herd/domain/herd';

import herd from '@/assets/farm.jpg';

import boneca from './photos/boneca-small.jpg';
import brownCow from './photos/brown-cow-small.jpg';
import calf from './photos/calf.jpg';
import calfSmall from './photos/calf-small.jpg';
import estrela from './photos/estrela.jpg';
import estrelaSmall from './photos/estrela-small.jpg';
import fumaca from './photos/fumaca.jpg';
import fumacaSmall from './photos/fumaca-small.jpg';
import malhada from './photos/malhada-small.jpg';
import mimosa from './photos/mimosa.jpg';
import mimosaSmall from './photos/mimosa-small.jpg';
import pintada from './photos/pintada.jpg';
import pintadaSmall from './photos/pintada-small.jpg';
import { ANIMAL, photoId } from './sample-ids';

/** Where the browser finds the two sizes of a photo. */
interface PhotoUrls {
  readonly full: string;
  readonly small: string;
}

export interface SamplePhoto {
  readonly id: string;
  readonly animalId: string;
  readonly takenOn: LocalDate;
  readonly urls: PhotoUrls;
}

const ofEstrela = { full: estrela, small: estrelaSmall };
const ofMimosa = { full: mimosa, small: mimosaSmall };

/** The photos of the design, which repeats some of them. Morena has none on purpose. */
export const SAMPLE_PHOTOS: readonly SamplePhoto[] = (
  [
    [ANIMAL.estrela, '2024-09-08', { full: pintada, small: pintadaSmall }],
    [ANIMAL.estrela, '2026-12-13', ofEstrela],
    [ANIMAL.estrela31, '2026-01-02', { full: herd, small: brownCow }],
    [ANIMAL.mimosa, '2019-03-12', { full: calf, small: calfSmall }],
    [ANIMAL.mimosa, '2026-08-14', ofMimosa],
    [ANIMAL.boneca, '2026-01-02', { full: herd, small: boneca }],
    [ANIMAL.pintada, '2026-01-20', { full: pintada, small: pintadaSmall }],
    [ANIMAL.fumaca, '2024-01-05', { full: fumaca, small: fumacaSmall }],
    [ANIMAL.malhada, '2026-01-02', { full: herd, small: malhada }],
    [ANIMAL.flor, '2026-01-02', { full: herd, small: malhada }],
    [ANIMAL.jandaia, '2026-01-02', { full: herd, small: brownCow }],
    [ANIMAL.cigana, '2026-01-02', { full: herd, small: boneca }],
    [ANIMAL.princesa, '2026-01-02', ofMimosa],
  ] as const
).map(([animalId, takenOn, urls], index) => ({ id: photoId(index), animalId, takenOn, urls }));
