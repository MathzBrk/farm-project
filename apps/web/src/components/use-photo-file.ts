import { useEffect, useState } from 'react';

import { useHerd } from '@/herd/herd-context';

/** The address of the file of a photo, while it is on the screen. */
export function usePhotoFile(photoId: string): string | null {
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
