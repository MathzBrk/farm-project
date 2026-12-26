import { useId } from 'react';

import { AnimalAvatar } from '@/components/AnimalAvatar';
import { tagLabel } from '@/herd/animal-labels';
import type { AnimalView } from '@/herd/animal-view';
import { useHerd } from '@/herd/herd-context';
import { mothersEver } from '@/herd/mothers';

import { UNKNOWN_MOTHER } from './new-animal';

interface MotherFieldProps {
  readonly value: string | null;
  readonly onChange: (mother: string) => void;
}

/** The mother, chosen by her photo. */
export function MotherField({ value, onChange }: MotherFieldProps) {
  const { animals } = useHerd();
  const name = useId();
  const choices: readonly (Pick<AnimalView, 'id' | 'label' | 'cover'> & { details: string })[] = [
    ...mothersEver(animals).map(({ id, label, cover, records, stateLabel }) => ({
      id,
      label,
      cover,
      details: records.animal.exit ? stateLabel : tagLabel(records.animal),
    })),
    { id: UNKNOWN_MOTHER, label: 'Não sei', cover: null, details: 'deixar em branco' },
  ];
  return (
    <fieldset>
      <legend className="mb-3.5 text-xl font-semibold">Quem é a mãe?</legend>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(6.5rem,100%),1fr))] gap-2">
        {choices.map(({ id, label, cover, details }) => (
          <label
            key={id}
            className="relative flex min-h-30 flex-col items-center justify-center gap-0.5 rounded-lg border-[1.5px] px-1 py-2 text-center has-checked:border-primary has-checked:bg-soft has-focus-visible:ring-3 has-focus-visible:ring-ring/50"
          >
            <input
              type="radio"
              name={name}
              checked={id === value}
              onChange={() => {
                onChange(id);
              }}
              className="absolute inset-0 cursor-pointer opacity-0"
            />
            <AnimalAvatar animal={{ cover }} className="size-15" />
            <span className="text-lg font-semibold">{label}</span>
            <span className="text-xs text-muted-foreground">{details}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
