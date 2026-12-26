import { cn } from 'cn';

import type { AnimalView } from '@/herd/animal-view';

import { CowDrawing } from './CowDrawing';

interface AnimalAvatarProps {
  readonly animal: Pick<AnimalView, 'cover'>;
  readonly className?: string;
}

/** The round photo of an animal. Its name is always beside it, so a screen reader skips it. */
export function AnimalAvatar({ animal: { cover }, className }: AnimalAvatarProps) {
  const look = cn('size-12 shrink-0 rounded-full object-cover', className);
  return cover ? (
    <img src={cover.small} alt="" className={look} />
  ) : (
    <CowDrawing aria-hidden className={look} />
  );
}
