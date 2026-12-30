import { X } from 'lucide-react';

import type { AnimalView } from '@/herd/animal-view';

import { AnimalAvatar } from './AnimalAvatar';
import { Button } from './ui/button';

interface FormHeaderProps {
  readonly animal?: AnimalView | undefined;
  /** Small, above the title. A screen reader says it again when it changes, as with the steps. */
  readonly caption: string;
  readonly title: string;
  readonly onClose: () => void;
  readonly closeLabel?: string;
}

/** The top of a screen without tabs: what it is about and the way out. */
export function FormHeader(props: FormHeaderProps) {
  const { animal, caption, title, onClose, closeLabel = 'Cancelar' } = props;
  return (
    <header className="flex items-center gap-3">
      {animal && <AnimalAvatar animal={animal} className="size-13" />}
      <div className="min-w-0 flex-1">
        <p role="status" className="text-muted-foreground wrap-anywhere">
          {caption}
        </p>
        <h1 className="text-4xl font-semibold">{title}</h1>
      </div>
      <Button
        variant="ghost"
        size="icon"
        aria-label={closeLabel}
        onClick={onClose}
        className="bg-muted text-foreground"
      >
        <X aria-hidden className="size-6.5" />
      </Button>
    </header>
  );
}
