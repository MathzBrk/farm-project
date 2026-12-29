import type { Cover } from '@/herd/animal-view';

import { usePhotoFile } from './use-photo-file';

interface AnimalPhotoProps {
  readonly photo: Cover;
  readonly alt: string;
  /** Gives the size, so nothing moves when the file takes the place of the small image. */
  readonly className: string;
}

/** A large photo. The small image shows at once, and the file as soon as it is read. */
export function AnimalPhoto({ photo: { photoId, small }, alt, className }: AnimalPhotoProps) {
  const file = usePhotoFile(photoId);
  return <img src={file ?? small} alt={alt} className={className} />;
}
