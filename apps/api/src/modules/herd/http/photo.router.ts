import {
  photoParamsSchema,
  photoUploadRequestSchema,
  photoUrlsRequestSchema,
} from '@family-herd/contracts/herd';
import { Router } from 'express';

import { notFound, parse } from '../../../platform/errors';
import { sessionOf } from '../../../platform/session';
import type { ConfirmPhotoUpload } from '../application/use-cases/confirm-photo-upload';
import type { ReadPhotoUrls } from '../application/use-cases/read-photo-urls';
import type { RequestPhotoUpload } from '../application/use-cases/request-photo-upload';
import { fileRefusal } from './photo-refusals';

type PhotoUseCases = {
  requestPhotoUpload: RequestPhotoUpload;
  confirmPhotoUpload: ConfirmPhotoUpload;
  readPhotoUrls: ReadPhotoUrls;
};

type Refusal = 'NOT_FOUND' | Parameters<typeof fileRefusal>[0];

const refusal = (error: Refusal, photoId: string) =>
  error === 'NOT_FOUND' ? notFound('Photo', photoId) : fileRefusal(error);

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
