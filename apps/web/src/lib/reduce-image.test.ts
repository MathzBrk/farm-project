import { beforeEach, describe, expect, it, vi } from 'vitest';

import { preparePhoto, reduceImage } from './reduce-image';

const file = new File(['with the place'], 'cow.png', { type: 'image/png' });

/** The next images that are opened have this size. */
function imagesOf(width: number, height: number): void {
  vi.spyOn(HTMLImageElement.prototype, 'naturalWidth', 'get').mockReturnValue(width);
  vi.spyOn(HTMLImageElement.prototype, 'naturalHeight', 'get').mockReturnValue(height);
}

describe('reduceImage', () => {
  const sizes: string[] = [];

  beforeEach(() => {
    sizes.length = 0;
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (
      this: HTMLCanvasElement,
      done,
      type,
    ) {
      sizes.push(`${String(this.width)}x${String(this.height)}`);
      done(new Blob(['drawn'], type === undefined ? {} : { type }));
    });
  });

  it.each([
    ['wide', 4000, 3000, '1600x1200'],
    ['tall', 3000, 4000, '1200x1600'],
    ['small', 800, 600, '800x600'],
  ])('gives the right size to a %s one', async (_shape, width, height, size) => {
    imagesOf(width, height);

    await reduceImage(file, 1600);

    expect(sizes).toEqual([size]);
  });

  it('never gives back the file as it came, even when it is small', async () => {
    imagesOf(800, 600);

    const reduced = await reduceImage(file, 1600);

    expect(await reduced?.text()).toBe('drawn');
    expect(reduced?.type).toBe('image/jpeg');
  });

  it('gives nothing for a file that is not an image', async () => {
    vi.spyOn(HTMLImageElement.prototype, 'decode').mockRejectedValue(new Error('EncodingError'));

    const reduced = await reduceImage(file, 1600);

    expect(reduced).toBeNull();
  });

  it.each([
    ['opens', () => undefined],
    ['does not open', () => Promise.reject(new Error('EncodingError'))],
  ])('releases the original when it %s', async (_how, decode) => {
    vi.spyOn(HTMLImageElement.prototype, 'decode').mockImplementation(async () => decode());
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:original');
    const release = vi.spyOn(URL, 'revokeObjectURL');

    await reduceImage(file, 1600);

    expect(release).toHaveBeenCalledExactlyOnceWith('blob:original');
  });

  it('prepares one to keep and one for the lists', async () => {
    imagesOf(4000, 3000);

    const files = await preparePhoto(file);

    expect(files).not.toBeNull();
    expect(sizes).toEqual(['1600x1200', '480x360']);
  });
});
