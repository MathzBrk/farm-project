import { type AnimalPhoto, type AnimalRecords, coverPhoto } from '@family-herd/domain/herd';

/**
 * The cover, if there were only the photos that `canUse` accepts. The one chosen by the family may
 * not be on this phone yet, and until then another takes its place.
 */
export const coverAmong = (
  records: AnimalRecords,
  canUse: (photo: AnimalPhoto) => boolean,
): AnimalPhoto | null => coverPhoto({ ...records, photos: records.photos.filter(canUse) });
