import { photoParamsSchema, photoUploadRequestSchema } from '@family-herd/contracts/herd';
import { Router } from 'express';

import { parse } from '../../../platform/errors';
import { sessionOf } from '../../../platform/session';
import type { ConfirmFarmCoverUpload } from '../application/use-cases/confirm-farm-cover-upload';
import type { RequestFarmCoverUpload } from '../application/use-cases/request-farm-cover-upload';
import { fileRefusal } from './photo-refusals';

type FarmCoverUseCases = {
  requestFarmCoverUpload: RequestFarmCoverUpload;
  confirmFarmCoverUpload: ConfirmFarmCoverUpload;
};

/** The cover of the farm, which has no record in the sync. Mount behind the session check. */
export function createFarmCoverRouter(useCases: FarmCoverUseCases): Router {
  const { requestFarmCoverUpload, confirmFarmCoverUpload } = useCases;
  const router = Router();

  router.post('/herd/photos/farm-cover/:photoId/upload', async (req, res) => {
    const { photoId } = parse(photoParamsSchema, req.params);
    const { contentType } = parse(photoUploadRequestSchema, req.body);
    const { farmId } = sessionOf(res);
    const result = await requestFarmCoverUpload.execute({ farmId, photoId, contentType });
    if (!result.ok) throw fileRefusal(result.error);
    res.json({ url: result.url });
  });

  router.post('/herd/photos/farm-cover/:photoId/uploaded', async (req, res) => {
    const { photoId } = parse(photoParamsSchema, req.params);
    const { farmId } = sessionOf(res);
    const result = await confirmFarmCoverUpload.execute({ farmId, photoId });
    if (!result.ok) throw fileRefusal(result.error);
    res.json({ farmCoverId: result.farmCoverId });
  });

  return router;
}
