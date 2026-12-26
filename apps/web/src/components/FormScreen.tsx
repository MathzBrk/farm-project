import { X } from 'lucide-react';
import type { ReactNode } from 'react';

import type { AnimalView } from '@/herd/animal-view';

import { AnimalAvatar } from './AnimalAvatar';
import { Button } from './ui/button';

interface FormScreenProps {
  readonly animal: AnimalView;
  readonly title: string;
  readonly onClose: () => void;
  readonly onSave: () => void;
  /** Why it cannot be saved yet. The button says it, so nobody finds out only after the tap. */
  readonly problem: string | null;
  readonly children: ReactNode;
}

/** A form about one animal, without the tabs: only the questions, "Salvar" and the way out. */
export function FormScreen(props: FormScreenProps) {
  const { animal, title, onClose, onSave, problem, children } = props;
  return (
    <main className="mx-auto min-h-dvh max-w-lg">
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (problem === null) onSave();
        }}
        className="flex min-h-dvh flex-col gap-3.5 px-5 pt-5 pb-6"
      >
        <header className="flex items-center gap-3">
          <AnimalAvatar animal={animal} className="size-13" />
          <div className="min-w-0 flex-1">
            <p className="text-muted-foreground">{animal.label}</p>
            <h1 className="text-4xl font-semibold">{title}</h1>
          </div>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Cancelar"
            onClick={onClose}
            className="bg-muted text-foreground"
          >
            <X aria-hidden className="size-6.5" />
          </Button>
        </header>
        {children}
        <Button type="submit" size="lg" disabled={problem !== null} className="mt-auto">
          {problem ?? 'Salvar'}
        </Button>
      </form>
    </main>
  );
}
