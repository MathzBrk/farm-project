import { z } from 'zod';

import { id, instant } from '../sync/fields';

/** Checked when the phone says the upload ended. */
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

const MAX_PHOTOS = 200;

/** The `:photoId` of the routes below. */
export const photoParamsSchema = z.object({ photoId: id });

/** `POST /api/herd/photos/:photoId/upload`, after the push registered the photo. */
export const photoUploadRequestSchema = z.object({
  contentType: z.enum(['image/jpeg', 'image/png', 'image/webp']),
});

/** The phone sends the file there with `PUT` and the same content type. */
export const photoUploadResponseSchema = z.object({ url: z.url() });

/** `POST /api/herd/photos/:photoId/uploaded`: the file is in the storage. */
export const photoUploadedResponseSchema = z.object({ uploadedAt: instant });

/**
 * `POST /api/herd/photos/farm-cover/:photoId/uploaded`: this is the photo of the farm now. It has
 * no record, so nothing is pushed before. `/upload` is asked and answered as for an animal.
 */
export const farmCoverUploadedResponseSchema = z.object({ farmCoverId: id });

/** `POST /api/herd/photos/urls`, also for the photo of the farm. */
export const photoUrlsRequestSchema = z.object({ photoIds: z.array(id).min(1).max(MAX_PHOTOS) });

/**
 * Photos that were not uploaded, were undone or are no longer the photo of the farm are left out.
 * The addresses expire.
 */
export const photoUrlsResponseSchema = z.object({
  photos: z.array(z.object({ photoId: id, url: z.url() })),
});
