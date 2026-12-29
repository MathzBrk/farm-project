import { logger } from './logger';

/** A photo ready to keep: the one the family receives, and a copy for the lists. */
export interface PhotoFiles {
  readonly full: Blob;
  readonly small: Blob;
}

const FULL_SIDE = 1600;
/** An open image takes memory by its pixels, and a list has one for each animal. */
const SMALL_SIDE = 480;
const QUALITY = 0.8;

/** Null when the phone cannot open the file. */
export async function preparePhoto(file: Blob): Promise<PhotoFiles | null> {
  const full = await reduceImage(file, FULL_SIDE);
  const small = full && (await smallCopy(full));
  return full && small && { full, small };
}

export const smallCopy = (image: Blob): Promise<Blob | null> => reduceImage(image, SMALL_SIDE);

/**
 * Writes the image again as a JPEG, at most `maxSide` wide and tall. One that is already small
 * keeps its size, but is never given back as it came: the camera writes in it where it was taken.
 */
export async function reduceImage(image: Blob, maxSide: number): Promise<Blob | null> {
  const url = URL.createObjectURL(image);
  try {
    // An `<img>` turns a photo taken sideways, as the camera asks. `createImageBitmap` may not.
    const picture = new Image();
    picture.src = url;
    await picture.decode();
    return await draw(picture, maxSide);
  } catch (error) {
    logger.warn('Could not open an image', { error });
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function draw(picture: HTMLImageElement, maxSide: number): Promise<Blob | null> {
  const { naturalWidth, naturalHeight } = picture;
  const scale = Math.min(1, maxSide / Math.max(naturalWidth, naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(naturalWidth * scale);
  canvas.height = Math.round(naturalHeight * scale);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('This browser cannot draw');
  // A JPEG has no transparency, which would become black.
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(picture, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve) => {
    canvas.toBlob(resolve, 'image/jpeg', QUALITY);
  });
}
