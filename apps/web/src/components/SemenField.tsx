import { useState } from 'react';

import { semenLabel } from '@/herd/animal-labels';
import { useHerd } from '@/herd/herd-context';

import { type Choice, ChoiceGroup } from './ChoiceGroup';
import { Input } from './ui/input';

const OTHER = 'other';
const UNKNOWN = 'unknown';
const NAME = 'name:';

interface SemenFieldProps {
  readonly legend: string;
  /** The only question of a step: one name below the other, with a few words more. */
  readonly large?: boolean;
  /** The name, null for "Não sei", or undefined while there is no answer. */
  readonly value: string | null | undefined;
  readonly onChange: (value: string | null | undefined) => void;
}

/** Which semen was used: one of the names used lately, another one, or not known. */
export function SemenField({ legend, large, value, onChange }: SemenFieldProps) {
  const { semenNames } = useHerd();
  const names = semenNames.slice(0, 3);
  const [choice, setChoice] = useState<string | null>(() => {
    if (value === undefined) return null;
    if (value === null) return UNKNOWN;
    return names.includes(value) ? `${NAME}${value}` : OTHER;
  });
  const [other, setOther] = useState(choice === OTHER ? (value ?? '') : '');
  const pick = (picked: string) => {
    setChoice(picked);
    if (picked === OTHER) onChange(other.trim() || undefined);
    else onChange(picked === UNKNOWN ? null : picked.slice(NAME.length));
  };
  return (
    <div className="flex flex-col gap-3.5">
      <ChoiceGroup
        legend={legend}
        choices={large ? largeChoices(names) : choicesOf(names)}
        value={choice}
        onChange={pick}
        large={large}
        columns={large ? 1 : 3}
      />
      {choice === OTHER && (
        <Input
          aria-label="Nome do sêmen"
          placeholder="Nome do sêmen (o pai)"
          value={other}
          onChange={(event) => {
            setOther(event.target.value);
            onChange(event.target.value.trim() || undefined);
          }}
        />
      )}
    </div>
  );
}

const choicesOf = (names: readonly string[]): Choice<string>[] => [
  ...names.map((name) => ({ value: `${NAME}${name}`, label: name })),
  { value: OTHER, label: 'Outro' },
  { value: UNKNOWN, label: 'Não sei' },
];

const largeChoices = (names: readonly string[]): Choice<string>[] => [
  ...names.map((name) => ({
    value: `${NAME}${name}`,
    label: semenLabel(name),
    details: 'já usado na fazenda',
  })),
  { value: OTHER, label: 'Outro sêmen', details: 'escrever o nome' },
  { value: UNKNOWN, label: 'Não sei', details: 'dá para anotar depois na ficha do bezerro' },
];
