import { type MouseEvent, type ReactNode, useRef, useState } from 'react';

import type { AnimalView } from '@/herd/animal-view';

import { FormHeader } from './FormHeader';
import { PhotoPreparing } from './photo-preparing';
import { type Step, StepBar } from './StepBar';
import { Button } from './ui/button';

interface FormScreenProps {
  /** The animal it is about, unless it is a new one. */
  readonly animal?: AnimalView;
  /** Small, above the title. Without it, how the animal is called. */
  readonly caption?: string;
  readonly title: string;
  readonly onClose: () => void;
  readonly onSave: () => void;
  /** Why it cannot be saved yet. The button says it, so nobody finds out only after the tap. */
  readonly problem: string | null;
  /** It is being saved: an answer changed now would be lost. */
  readonly isBusy: boolean;
  /** The photo did not fit on the phone, with a way to save the rest when there is one. */
  readonly noSpace?: NoSpaceNoticeProps | null;
  /** Only in a form with several steps. */
  readonly step?: Step;
  /** Back to the step before; null in the first one. */
  readonly onBack?: (() => void) | null;
  readonly submitLabel?: string;
  readonly children: ReactNode;
}

/** A form about one animal, without the tabs: only the questions, "Salvar" and the way out. */
export function FormScreen(props: FormScreenProps) {
  const { animal, title, onClose, onSave, step, onBack, children } = props;
  const { submitLabel = 'Salvar', caption = animal?.label ?? '' } = props;
  const { isBusy, obstacle, noSpace, setIsPreparing } = useObstacle(props);
  const { ignoreDoubleTap, forgetTap } = useDoubleTapGuard();
  return (
    <main className="mx-auto min-h-dvh max-w-lg">
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (obstacle === null) onSave();
        }}
        onChange={forgetTap}
        className="flex min-h-dvh flex-col gap-3.5 px-5 pt-5 pb-6"
      >
        <FormHeader
          animal={animal}
          caption={step ? `Passo ${String(step.current)} de ${String(step.count)}` : caption}
          title={title}
          onClose={onClose}
        />
        {step && <StepBar {...step} />}
        <fieldset disabled={isBusy} className="contents">
          <PhotoPreparing value={setIsPreparing}>{children}</PhotoPreparing>
        </fieldset>
        {noSpace && <NoSpaceNotice {...noSpace} />}
        <div className="mt-auto flex gap-2.5">
          {onBack && <StepBackButton isBusy={isBusy} onBack={onBack} />}
          <Button
            type="submit"
            size="lg"
            disabled={obstacle !== null}
            onClick={ignoreDoubleTap}
            className="flex-1"
          >
            {obstacle ?? submitLabel}
          </Button>
        </div>
      </form>
    </main>
  );
}

interface NoSpaceNoticeProps {
  /** Twins may have one each, and none of them was saved. */
  readonly photoCount: number;
  /** Null in a form only for a photo: without it there is nothing to save. */
  readonly saveWithoutPhoto: (() => void) | null;
}

function NoSpaceNotice({ photoCount, saveWithoutPhoto }: NoSpaceNoticeProps) {
  const isOne = photoCount === 1;
  return (
    <div role="alert" className="flex flex-col gap-2.5">
      <p className="text-lg font-semibold text-destructive-foreground">
        {isOne ? 'A foto não coube' : 'As fotos não couberam'} neste celular. Nada foi salvo ainda.
      </p>
      {saveWithoutPhoto && (
        <Button variant="outline" size="lg" onClick={saveWithoutPhoto}>
          {isOne ? 'Salvar sem a foto' : 'Salvar sem as fotos'}
        </Button>
      )}
    </div>
  );
}

interface StepBackButtonProps {
  readonly isBusy: boolean;
  readonly onBack: () => void;
}

const StepBackButton = ({ isBusy, onBack }: StepBackButtonProps) => (
  <Button variant="outline" size="lg" disabled={isBusy} onClick={onBack} className="px-6.5">
    Voltar
  </Button>
);

type ObstacleProps = Pick<FormScreenProps, 'isBusy' | 'problem' | 'noSpace'>;

/** While a photo is prepared, saving would leave it out and an answer given now could be lost. */
function useObstacle({ isBusy, problem, noSpace = null }: ObstacleProps) {
  const [isPreparing, setIsPreparing] = useState(false);
  return {
    isBusy: isBusy || isPreparing,
    obstacle: isPreparing ? 'Preparando a foto…' : problem,
    noSpace: isPreparing ? null : noSpace,
    setIsPreparing,
  };
}

const DOUBLE_TAP_MS = 400;

/** The next step has its button in the same place: a double tap would answer it unread. */
function useDoubleTapGuard() {
  const lastTap = useRef(-Infinity);
  return {
    ignoreDoubleTap: (event: MouseEvent) => {
      // Without a finger or a mouse, as from a keyboard, there is no double tap.
      if (event.detail === 0) return;
      if (event.timeStamp - lastTap.current < DOUBLE_TAP_MS) event.preventDefault();
      else lastTap.current = event.timeStamp;
    },
    /** An answer in between means that the person saw the step. */
    forgetTap: () => {
      lastTap.current = -Infinity;
    },
  };
}
