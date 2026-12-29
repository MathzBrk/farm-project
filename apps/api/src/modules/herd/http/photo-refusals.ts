import { ErrorCode } from '@family-herd/contracts/errors';

import { HttpError } from '../../../platform/errors';

const REFUSALS = {
  ALREADY_UPLOADED: () => new HttpError(409, ErrorCode.CONFLICT, 'This photo was already uploaded'),
  NO_FILE: () => new HttpError(409, ErrorCode.CONFLICT, 'The file did not reach the storage'),
  TOO_LARGE: () => new HttpError(413, ErrorCode.PAYLOAD_TOO_LARGE, 'The photo is too large'),
  WRONG_TYPE: () =>
    new HttpError(415, ErrorCode.UNSUPPORTED_MEDIA_TYPE, 'The file is not an accepted image'),
};

/** What to answer when the file of a photo, of an animal or of the farm, is refused. */
export const fileRefusal = (error: keyof typeof REFUSALS): HttpError => REFUSALS[error]();
