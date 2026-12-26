import { plainText } from '@family-herd/domain/herd';

import { AnimalAvatar } from '@/components/AnimalAvatar';
import { TextField } from '@/components/TextField';
import { animalMention, tagLabel } from '@/herd/animal-labels';
import type { AnimalView } from '@/herd/animal-view';
import { useHerd } from '@/herd/herd-context';

import type { NewAnimalAnswers } from './new-animal';

interface NameStepProps {
  readonly answers: NewAnimalAnswers;
  readonly onChange: (answers: Partial<NewAnimalAnswers>) => void;
  /** The animal on the farm that already has the typed tag. */
  readonly tagOwner: AnimalView | null;
}

/** Both can stay blank. A repeated tag blocks; a repeated name only gets a warning. */
export function NameStep({ answers: { name, earTag }, onChange, tagOwner }: NameStepProps) {
  return (
    <>
      <h2 className="pt-2 text-6xl font-bold tracking-tight">Nome e número</h2>
      <p className="-mt-2 text-lg text-muted-foreground">Os dois podem ficar em branco.</p>
      <TextField
        label="Nome"
        placeholder="Ex.: Mimosa"
        value={name}
        onChange={(typed) => {
          onChange({ name: typed });
        }}
      />
      <TextField
        label="Número do brinco"
        placeholder="Ex.: 045"
        inputMode="numeric"
        value={earTag}
        onChange={(typed) => {
          onChange({ earTag: typed });
        }}
      />
      <div role="status">
        {tagOwner ? <RepeatedTag owner={tagOwner} /> : <RepeatedName name={name} />}
      </div>
    </>
  );
}

function RepeatedTag({ owner }: { readonly owner: AnimalView }) {
  return (
    <div className="flex items-center gap-3 rounded-lg bg-destructive px-3.5 py-3 text-lg font-semibold text-destructive-foreground">
      <AnimalAvatar animal={owner} />
      <p>
        Esse número já é d{animalMention(owner.records.animal, owner.mother)}. Confira o brinco.
      </p>
    </div>
  );
}

function RepeatedName({ name }: { readonly name: string }) {
  const { animals } = useHerd();
  const typed = plainText(name.trim());
  const namesake = animals
    .map(({ records }) => records.animal)
    .find((animal) => typed && !animal.exit && plainText(animal.name ?? '') === typed);
  if (!namesake) return null;
  const tag = namesake.earTag === null ? '' : ` (${tagLabel(namesake)})`;
  return (
    <p className="rounded-lg bg-muted px-3.5 py-3 text-lg text-[#3f3f46]">
      Já tem {namesake.sex === 'F' ? 'uma' : 'um'} {namesake.name}
      {tag}. Tudo bem, o número ajuda a separar.
    </p>
  );
}
