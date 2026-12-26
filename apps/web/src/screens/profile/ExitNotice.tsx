import type { Exit } from '@family-herd/domain/herd';

import type { AnimalView } from '@/herd/animal-view';
import { fullDate } from '@/herd/dates';
import { exitDetails, exitLabel } from '@/herd/exit-labels';
import { useHerd } from '@/herd/herd-context';
import { UndoExitButton } from '@/screens/exit/UndoExitButton';

interface ExitNoticeProps {
  readonly animal: AnimalView;
  readonly exit: Exit;
}

/** When and how the animal left the farm. */
export function ExitNotice({ animal, exit }: ExitNoticeProps) {
  const { memberName } = useHerd();
  const details = exitDetails(exit);
  return (
    <section
      aria-label="Saiu da fazenda"
      className="flex flex-col gap-1 rounded-xl border bg-[#fafafa] px-4 py-3.5 text-sm text-muted-foreground"
    >
      <p className="text-xl font-bold text-foreground">
        {exitLabel(exit, animal.records.animal.sex)} em {fullDate(exit.leftOn)}
      </p>
      {details && <p className="text-base text-[#3f3f46]">{details}</p>}
      <p>registrado por {memberName(exit.registeredBy)}</p>
      <p>Não está mais no rebanho. A história fica guardada.</p>
      {animal.actions.includes('undoExit') && <UndoExitButton animal={animal} />}
    </section>
  );
}
