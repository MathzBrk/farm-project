import { type ReactNode, useId } from 'react';

interface PillGroupProps<T extends string> {
  readonly legend: string;
  readonly choices: readonly {
    readonly value: T;
    readonly label: string;
    readonly picture?: ReactNode;
  }[];
  readonly value: T;
  readonly onChange: (value: T) => void;
}

/** One choice among small buttons, for what is secondary on the screen. */
export function PillGroup<T extends string>(props: PillGroupProps<T>) {
  const { legend, choices, value, onChange } = props;
  const name = useId();
  return (
    <fieldset>
      <legend className="mb-3 text-lg font-semibold">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {choices.map(({ value: id, label, picture }) => (
          <label
            key={id}
            className="relative inline-flex min-h-12 items-center gap-2 rounded-full border px-3.5 font-semibold has-checked:border-foreground has-checked:bg-foreground has-checked:text-background has-focus-visible:ring-3 has-focus-visible:ring-ring/50"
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
            {picture}
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
