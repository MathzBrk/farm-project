import { Plus, Tag } from 'lucide-react';

import { AnimalAvatar } from '@/components/AnimalAvatar';
import { PictureRow } from '@/components/PictureRow';
import { semenLabel } from '@/herd/animal-labels';
import type { AnimalView } from '@/herd/animal-view';
import { useHerd } from '@/herd/herd-context';

export function FamilyTab({ animal }: { readonly animal: AnimalView }) {
  const { mother, father } = animal;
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
      <FatherRow animal={animal} />
    </ul>
  );
}

/** Whoever knows the mother may still find out the semen: the row then opens the form. */
function FatherRow({ animal }: { readonly animal: AnimalView }) {
  const { id, father, mother, records } = animal;
  if (father === null && mother && !records.animal.exit) {
    return (
      <PictureRow
        to={`/animals/${id}/father`}
        picture={
          <span className="flex size-12 shrink-0 items-center justify-center rounded-full border border-dashed border-primary text-primary">
            <Plus aria-hidden className="size-5.5" />
          </span>
        }
        caption="Pai não anotado"
        title="Adicionar pai"
      />
    );
  }
  return (
    <PictureRow
      picture={
        <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
          <Tag aria-hidden className="size-5.5" />
        </span>
      }
      caption="Pai"
      title={semenLabel(father)}
    />
  );
}
