import { cn } from 'cn';
import { useId } from 'react';

export interface Choice<T extends string> {
  readonly value: T;
  readonly label: string;
  /** A second line, smaller. */
  readonly details?: string;
}

interface ChoiceGroupProps<T extends string> {
  /** The question. */
  readonly legend: string;
  /** Beside the question, such as "se souber". */
  readonly hint?: string;
  readonly choices: readonly Choice<T>[];
  /** Null until the person chooses. */
  readonly value: T | null;
  readonly onChange: (value: T) => void;
  /** The question is the title of a step. */
  readonly large?: boolean | undefined;
  /** How many fit side by side; with a larger text, fewer. */
  readonly columns: 1 | 2 | 3;
}

const COLUMNS = {
  1: 'gap-3.5',
  2: 'grid-cols-[repeat(auto-fit,minmax(min(8rem,100%),1fr))]',
  3: 'grid-cols-[repeat(auto-fit,minmax(min(6.5rem,100%),1fr))]',
} as const;

/** A question answered with one tap on a large button. */
export function ChoiceGroup<T extends string>(props: ChoiceGroupProps<T>) {
  const { legend, hint, choices, value, onChange, large, columns } = props;
  const name = useId();
  return (
    <fieldset>
      <legend
        className={cn(
          'mb-3.5',
          large ? 'pt-2 text-6xl font-bold tracking-tight' : 'text-xl font-semibold',
        )}
      >
        {legend}
        {hint && <span className="text-lg font-normal text-muted-foreground"> {hint}</span>}
      </legend>
      <div className={cn('grid gap-2', COLUMNS[columns])}>
        {choices.map((choice) => (
          <label
            key={choice.value}
            className={cn(
              'relative flex min-h-15 flex-col justify-center rounded-lg border-[1.5px] py-2 text-xl leading-tight font-semibold has-checked:border-primary has-checked:bg-primary has-checked:text-primary-foreground has-focus-visible:ring-3 has-focus-visible:ring-ring/50',
              columns === 1 ? 'px-5' : 'items-center px-2 text-center',
              large && 'min-h-18.5 text-4xl',
            )}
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
            {choice.details && <span className="text-lg font-normal">{choice.details}</span>}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
