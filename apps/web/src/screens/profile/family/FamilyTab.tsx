import { Tag } from 'lucide-react';

import { AnimalAvatar } from '@/components/AnimalAvatar';
import { PictureRow } from '@/components/PictureRow';
import { semenLabel } from '@/herd/animal-labels';
import type { AnimalView } from '@/herd/animal-view';
import { useHerd } from '@/herd/herd-context';

export function FamilyTab({ animal: { mother, father } }: { readonly animal: AnimalView }) {
  const { animals } = useHerd();
  const motherView = animals.find(({ id }) => id === mother?.id);
  if (!motherView && father === null) {
    return (
      <p className="py-2.5 text-md text-muted-foreground">A mãe e o pai não foram anotados.</p>
    );
  }
  return (
    <ul>
      {motherView && (
        <PictureRow
          to={`/animals/${motherView.id}`}
          picture={<AnimalAvatar animal={motherView} />}
          caption="Mãe"
          title={motherView.label}
        />
      )}
      <PictureRow
        picture={
          <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
            <Tag aria-hidden className="size-5.5" />
          </span>
        }
        caption="Pai"
        title={father === null ? 'Não anotado' : semenLabel(father)}
      />
    </ul>
  );
}
