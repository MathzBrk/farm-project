import type { SamplePhoto } from '@/mock/sample-photos';

import { ANIMAL, photoId } from './demo-ids';
import { type PhotoSource, SOURCE } from './photo-sources';
import boneca from './photos/boneca.jpg';
import bonecaSmall from './photos/boneca-small.jpg';
import cigana from './photos/cigana.jpg';
import ciganaSmall from './photos/cigana-small.jpg';
import estrela from './photos/estrela.jpg';
import estrelaSmall from './photos/estrela-small.jpg';
import estrela31 from './photos/estrela31.jpg';
import estrela31Small from './photos/estrela31-small.jpg';
import flor from './photos/flor.jpg';
import florSmall from './photos/flor-small.jpg';
import fumaca from './photos/fumaca.jpg';
import fumacaSmall from './photos/fumaca-small.jpg';
import jandaia from './photos/jandaia.jpg';
import jandaiaSmall from './photos/jandaia-small.jpg';
import mimosa from './photos/mimosa.jpg';
import mimosaSmall from './photos/mimosa-small.jpg';
import pingo from './photos/pingo.jpg';
import pingoSmall from './photos/pingo-small.jpg';
import pintada from './photos/pintada.jpg';
import pintadaSmall from './photos/pintada-small.jpg';
import sereno from './photos/sereno.jpg';
import serenoSmall from './photos/sereno-small.jpg';

interface DemoPhoto extends Pick<SamplePhoto, 'id' | 'animalId' | 'urls'> {
  readonly daysAgo: number;
  readonly source: PhotoSource;
}

/** One picture for each animal, so they can be told apart. Those left out have none on purpose. */
export const DEMO_PHOTOS: readonly DemoPhoto[] = (
  [
    [ANIMAL.estrela, 12, SOURCE.halfBlood, { full: estrela, small: estrelaSmall }],
    [ANIMAL.mimosa, 118, SOURCE.fiveEighths, { full: mimosa, small: mimosaSmall }],
    [ANIMAL.pintada, 100, SOURCE.spottedCalf, { full: pintada, small: pintadaSmall }],
    [ANIMAL.pingo, 100, SOURCE.motherAndCalf, { full: pingo, small: pingoSmall }],
    [ANIMAL.cigana, 230, SOURCE.motherAndCalf, { full: cigana, small: ciganaSmall }],
    [ANIMAL.sereno, 60, SOURCE.brownCalf, { full: sereno, small: serenoSmall }],
    [ANIMAL.fumaca, 45, SOURCE.grazing, { full: fumaca, small: fumacaSmall }],
    [ANIMAL.boneca, 200, SOURCE.gyrHerd, { full: boneca, small: bonecaSmall }],
    [ANIMAL.flor, 70, SOURCE.gyrHerd, { full: flor, small: florSmall }],
    [ANIMAL.jandaia, 70, SOURCE.gyrHerd, { full: jandaia, small: jandaiaSmall }],
    [ANIMAL.estrela31, 200, SOURCE.gyrHerd, { full: estrela31, small: estrela31Small }],
  ] as const
).map(([animalId, daysAgo, source, urls], index) => ({
  id: photoId(index),
  animalId,
  daysAgo,
  source,
  urls,
}));

export function smallPhotoOf(animalId: string): string {
  const photo = DEMO_PHOTOS.find((one) => one.animalId === animalId);
  if (!photo) throw new Error('This animal has no photo');
  return photo.urls.small;
}
