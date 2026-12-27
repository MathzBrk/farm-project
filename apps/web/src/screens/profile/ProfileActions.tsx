import { type Action, nursingCalves } from '@family-herd/domain/herd';
import { Book, Camera, LogOut, Plus } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';

import { Button } from '@/components/ui/button';
import { animalLabel } from '@/herd/animal-labels';
import type { AnimalView } from '@/herd/animal-view';
import { fullDate } from '@/herd/dates';
import { useHerd } from '@/herd/herd-context';

interface ActionsProps {
  readonly animal: AnimalView;
}

/**
 * What can be recorded now. The domain decides it, from the history of the animal. Only the photo
 * is not an action of the domain: it can be taken while the animal is on the farm.
 */
export function ProfileActions({ animal }: ActionsProps) {
  const { id, actions } = animal;
  const offers = (action: Action) => actions.includes(action);
  return (
    <div className="flex flex-col gap-2">
      <MainAction animal={animal} />
      <OtherActions animal={animal} />
      {offers('registerPregnancyLoss') && (
        <ActionLink to={recordPath(id, 'pregnancy-loss')}>Perdeu a cria</ActionLink>
      )}
      {offers('registerWeaning') && <NursingCalves animal={animal} />}
      <NursingNote animal={animal} />
      {offers('registerExit') && (
        <ActionLink to={`/animals/${id}/exit`} variant="destructive">
          <LogOut aria-hidden />
          Vendeu ou morreu
        </ActionLink>
      )}
    </div>
  );
}

/** Less common than the main action, two by two. An old event can come at any time. */
function OtherActions({ animal: { id, actions, breeding, isNursing, records } }: ActionsProps) {
  const { takesPhotos } = useHerd();
  if (records.animal.exit !== null) return null;
  const photo = takesPhotos && (
    <ActionLink to={recordPath(id, 'photo')}>
      <Camera aria-hidden />
      Foto
    </ActionLink>
  );
  const notebook = `/animals/${id}/notebook`;
  if (actions.includes('registerPregnancy')) {
    return (
      <>
        <Pair>
          <ActionLink to={recordPath(id, 'insemination')}>Inseminou de novo</ActionLink>
          {photo}
        </Pair>
        <Pair>
          <ActionLink to={`/animals/${id}/calving`} variant="ghost">
            Já pariu?
          </ActionLink>
          <ActionLink to={notebook} variant="ghost">
            Do caderno
          </ActionLink>
        </Pair>
      </>
    );
  }
  if (actions.includes('registerExistingPregnancy')) {
    return (
      <>
        <Pair>
          <ActionLink to={recordPath(id, 'existing-pregnancy')}>Já está prenhe</ActionLink>
          {photo}
        </Pair>
        <ActionLink to={notebook} variant="ghost">
          Passar do caderno
        </ActionLink>
      </>
    );
  }
  return (
    <Pair>
      {photo}
      {(breeding.type === 'pregnant' || (records.weaning === null && !isNursing)) && (
        <ActionLink to={notebook}>
          <Book aria-hidden />
          Do caderno
        </ActionLink>
      )}
    </Pair>
  );
}

const recordPath = (animalId: string, event: string) => `/animals/${animalId}/record/${event}`;

/** The next thing expected to happen to the animal. */
function MainAction({ animal: { id, actions, breeding, isNursing } }: ActionsProps) {
  if (actions.includes('registerCalving')) {
    return (
      <ActionLink to={`/animals/${id}/calving`} variant="default">
        <Plus aria-hidden />
        Registrar parto
      </ActionLink>
    );
  }
  if (actions.includes('registerPregnancy')) {
    return (
      <ActionLink to={recordPath(id, 'pregnancy')} variant="default">
        <Plus aria-hidden />
        Ficou prenhe
      </ActionLink>
    );
  }
  if (actions.includes('registerInsemination') && breeding.type === 'open') {
    return (
      <ActionLink to={recordPath(id, 'insemination')} variant="default">
        <Plus aria-hidden />
        Inseminou
      </ActionLink>
    );
  }
  if (!isNursing) return null;
  return (
    <ActionLink to={recordPath(id, 'weaning')} variant="default">
      Desmamou
    </ActionLink>
  );
}

/** The weaning of each calf, for who opened the mother and not the calf. */
function NursingCalves({ animal: { records } }: ActionsProps) {
  const { today } = useHerd();
  return nursingCalves(records, today).map((calf) => (
    <ActionLink key={calf.id} to={recordPath(calf.id, 'weaning')}>
      {animalLabel(calf, records.animal)} desmamou
    </ActionLink>
  ));
}

function NursingNote({ animal: { isNursing, records } }: ActionsProps) {
  const { bornOn } = records.animal;
  if (!isNursing || bornOn === null) return null;
  return (
    <p className="text-md text-muted-foreground">Ainda mamando. Nasceu em {fullDate(bornOn)}.</p>
  );
}

interface ActionLinkProps {
  readonly to: string;
  /** Outlined, unless it is the main thing to do now. */
  readonly variant?: 'default' | 'outline' | 'ghost' | 'destructive';
  readonly children: ReactNode;
}

const ActionLink = ({ to, variant = 'outline', children }: ActionLinkProps) => (
  <Button asChild variant={variant}>
    <Link to={to}>{children}</Link>
  </Button>
);

/** Two buttons side by side; one below the other with a larger text. */
const Pair = ({ children }: { readonly children: ReactNode }) => (
  <div className="grid grid-cols-[repeat(auto-fit,minmax(min(9rem,100%),1fr))] gap-2 empty:hidden">
    {children}
  </div>
);
