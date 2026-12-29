import farmPicture from '@/assets/farm.jpg';
import { useHerd } from '@/herd/herd-context';

import { LargePhoto } from './LargePhoto';

interface FarmPhotoProps {
  readonly alt: string;
  /** Gives the size, as in `LargePhoto`. */
  readonly className: string;
}

/** The cover of the farm or, while this phone has none, the picture of the app. */
export function FarmPhoto({ alt, className }: FarmPhotoProps) {
  const { cover } = useHerd().farm;
  if (cover) return <LargePhoto photo={cover} alt={alt} className={className} />;
  return <img src={farmPicture} alt={alt} className={className} />;
}
