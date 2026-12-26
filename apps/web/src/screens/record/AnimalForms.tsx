import { Outlet, useParams } from 'react-router';

import { useHerd } from '@/herd/herd-context';
import { NotFoundScreen } from '@/screens/not-found/NotFoundScreen';

/** The route above every form about one animal: finds it once for all of them. */
export function AnimalForms() {
  const { animalId } = useParams();
  const { animals } = useHerd();
  const animal = animals.find(({ id }) => id === animalId);
  if (!animal) return <NotFoundScreen>Não achamos este animal.</NotFoundScreen>;
  return <Outlet context={animal} />;
}
