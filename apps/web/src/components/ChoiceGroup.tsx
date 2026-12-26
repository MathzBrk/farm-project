import { cn } from 'cn';
import { useId } from 'react';

export interface Choice<T extends string> {
  readonly value: T;
  readonly label: string;
}

interface ChoiceGroupProps<T extends string> {
  /** The question. */
  readonly legend: string;
  readonly choices: readonly Choice<T>[];
  /** Null until the person chooses. */
  readonly value: T | null;
  readonly onChange: (value: T) => void;
  /** How many fit side by side; with a larger text, fewer. */
  readonly columns: 1 | 2 | 3;
}

const COLUMNS = {
  1: '',
  2: 'grid-cols-[repeat(auto-fit,minmax(min(10rem,100%),1fr))]',
  3: 'grid-cols-[repeat(auto-fit,minmax(min(6.5rem,100%),1fr))]',
} as const;

/** A question answered with one tap on a large button. */
export function ChoiceGroup<T extends string>(props: ChoiceGroupProps<T>) {
  const { legend, choices, value, onChange, columns } = props;
  const name = useId();
  return (
    <fieldset>
      <legend className="mb-3.5 text-xl font-semibold">{legend}</legend>
      <div className={cn('grid gap-2', COLUMNS[columns])}>
        {choices.map((choice) => (
          <label
            key={choice.value}
            className="relative flex min-h-15 items-center justify-center rounded-lg border-[1.5px] px-2 py-2 text-center text-xl leading-tight font-semibold has-checked:border-primary has-checked:bg-primary has-checked:text-primary-foreground has-focus-visible:ring-3 has-focus-visible:ring-ring/50"
          >
            <input
              type="radio"
              name={name}
              checked={choice.value === value}
              onChange={() => {
                onChange(choice.value);
              }}
              className="absolute inset-0 cursor-pointer opacity-0"
            />
            {choice.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
