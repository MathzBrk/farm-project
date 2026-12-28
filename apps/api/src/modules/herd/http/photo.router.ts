import { ErrorCode } from '@family-herd/contracts/errors';
import {
  photoParamsSchema,
  photoUploadRequestSchema,
  photoUrlsRequestSchema,
} from '@family-herd/contracts/herd';
import { Router } from 'express';

import { HttpError, notFound, parse } from '../../../platform/errors';
import { sessionOf } from '../../../platform/session';
import type { ConfirmPhotoUpload } from '../application/use-cases/confirm-photo-upload';
import type { ReadPhotoUrls } from '../application/use-cases/read-photo-urls';
import type { RequestPhotoUpload } from '../application/use-cases/request-photo-upload';

type PhotoUseCases = {
  requestPhotoUpload: RequestPhotoUpload;
  confirmPhotoUpload: ConfirmPhotoUpload;
  readPhotoUrls: ReadPhotoUrls;
};

const REFUSALS = {
  ALREADY_UPLOADED: () => new HttpError(409, ErrorCode.CONFLICT, 'This photo was already uploaded'),
  NO_FILE: () => new HttpError(409, ErrorCode.CONFLICT, 'The file did not reach the storage'),
  TOO_LARGE: () => new HttpError(413, ErrorCode.PAYLOAD_TOO_LARGE, 'The photo is too large'),
  WRONG_TYPE: () =>
    new HttpError(415, ErrorCode.UNSUPPORTED_MEDIA_TYPE, 'The file is not an accepted image'),
};

function refusal(error: 'NOT_FOUND' | keyof typeof REFUSALS, photoId: string): HttpError {
  return error === 'NOT_FOUND' ? notFound('Photo', photoId) : REFUSALS[error]();
}

/** The files of the photos. Their records arrive through the sync. Mount behind the session check. */
export function createPhotoRouter(useCases: PhotoUseCases): Router {
  const { requestPhotoUpload, confirmPhotoUpload, readPhotoUrls } = useCases;
  const router = Router();

  router.post('/herd/photos/:photoId/upload', async (req, res) => {
    const { photoId } = parse(photoParamsSchema, req.params);
    const { contentType } = parse(photoUploadRequestSchema, req.body);
    const { farmId } = sessionOf(res);
    const result = await requestPhotoUpload.execute({ farmId, photoId, contentType });
    if (!result.ok) throw refusal(result.error, photoId);
    res.json({ url: result.url });
  });

  router.post('/herd/photos/:photoId/uploaded', async (req, res) => {
    const { photoId } = parse(photoParamsSchema, req.params);
    const { farmId } = sessionOf(res);
    const result = await confirmPhotoUpload.execute({ farmId, photoId });
    if (!result.ok) throw refusal(result.error, photoId);
    res.json({ uploadedAt: result.uploadedAt });
  });

  router.post('/herd/photos/urls', async (req, res) => {
    const { photoIds } = parse(photoUrlsRequestSchema, req.body);
    const { farmId } = sessionOf(res);
    res.json({ photos: await readPhotoUrls.execute({ farmId, photoIds }) });
  });

  return router;
}
