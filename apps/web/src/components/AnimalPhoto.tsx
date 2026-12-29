import { useEffect, useState } from 'react';

import type { Cover } from '@/herd/animal-view';
import { useHerd } from '@/herd/herd-context';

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

/** The address of the file of a photo, while it is on the screen. */
function usePhotoFile(photoId: string): string | null {
  const { readPhoto } = useHerd();
  const [file, setFile] = useState<{ readonly photoId: string; readonly address: string }>();
  useEffect(() => {
    let isGone = false;
    let address: string | null = null;
    void readPhoto(photoId).then((blob) => {
      if (!blob || isGone) return;
      address = URL.createObjectURL(blob);
      setFile({ photoId, address });
    });
    return () => {
      isGone = true;
      if (address !== null) URL.revokeObjectURL(address);
    };
  }, [photoId, readPhoto]);
  return file?.photoId === photoId ? file.address : null;
}
