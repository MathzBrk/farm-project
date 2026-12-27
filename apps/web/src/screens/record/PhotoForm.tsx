import { Navigate } from 'react-router';

import { useHerd } from '@/herd/herd-context';

import { DayForm } from './DayForm';
import { useFormAnimal } from './use-recording';

export function PhotoForm() {
  const { id } = useFormAnimal();
  const { takesPhotos } = useHerd();
  if (!takesPhotos) return <Navigate to={`/animals/${id}`} replace />;
  return <DayForm title="Foto" photo="required" />;
}
