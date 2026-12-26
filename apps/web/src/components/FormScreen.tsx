import { X } from 'lucide-react';
import type { ReactNode } from 'react';

import type { AnimalView } from '@/herd/animal-view';

import { AnimalAvatar } from './AnimalAvatar';
import { type Step, StepBar } from './StepBar';
import { Button } from './ui/button';

interface FormScreenProps {
  readonly animal: AnimalView;
  /** Small, above the title. Without it, how the animal is called. */
  readonly caption?: string;
  readonly title: string;
  readonly onClose: () => void;
  readonly onSave: () => void;
  /** Why it cannot be saved yet. The button says it, so nobody finds out only after the tap. */
  readonly problem: string | null;
  /** Only in a form with several steps. */
  readonly step?: Step;
  /** Back to the step before; null in the first one. */
  readonly onBack?: (() => void) | null;
  readonly submitLabel?: string;
  readonly children: ReactNode;
}

/** A form about one animal, without the tabs: only the questions, "Salvar" and the way out. */
export function FormScreen(props: FormScreenProps) {
  const { animal, title, onClose, onSave, problem, step, onBack, children } = props;
  const { submitLabel = 'Salvar', caption = animal.label } = props;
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
            <p role={step && 'status'} className="text-muted-foreground">
              {step ? `Passo ${String(step.current)} de ${String(step.count)}` : caption}
            </p>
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
        {step && <StepBar {...step} />}
        {children}
        <div className="mt-auto flex gap-2.5">
          {onBack && (
            <Button variant="outline" size="lg" onClick={onBack} className="px-6.5">
              Voltar
            </Button>
          )}
          <Button type="submit" size="lg" disabled={problem !== null} className="flex-1">
            {problem ?? submitLabel}
          </Button>
        </div>
      </form>
    </main>
  );
}
