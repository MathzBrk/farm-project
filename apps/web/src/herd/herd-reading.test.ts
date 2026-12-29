import { describe, expect, it } from 'vitest';

import { sampleHerd } from '@/mock/sample-herd';

import { readHerd } from './herd-reading';

const TODAY = '2026-12-14';
const herd = sampleHerd(TODAY);

const factsWith = (farmCoverId: string | null) => ({
  today: TODAY,
  photosHere: { small: new Map([['farm', 'blob:farm']]), isReceiving: false, farmCoverId },
  recentIds: [],
});

describe('readHerd', () => {
  it('gives the cover of the farm that this phone shows', () => {
    const { farm } = readHerd(herd, factsWith('farm'));

    expect(farm.cover).toEqual({ photoId: 'farm', small: 'blob:farm' });
  });

  it.each([
    ['the farm has none', null],
    ['its image is not on this phone', 'another'],
  ])('gives no cover when %s', (_, farmCoverId) => {
    const { farm } = readHerd(herd, factsWith(farmCoverId));

    expect(farm.cover).toBeNull();
  });
});
