import { type ComponentProps, type ReactNode, useId } from 'react';

import { Input } from './ui/input';

type InputHints = 'inputMode' | 'placeholder' | 'autoCapitalize' | 'spellCheck';

interface TextFieldProps extends Pick<ComponentProps<'input'>, InputHints> {
  readonly label: string;
  readonly value: string;
  readonly onChange: (value: string) => void;
  /** Smaller, after the question, such as "se quiser anotar". */
  readonly hint?: string;
  /** Inside the field, before what is typed, such as "R$". */
  readonly prefix?: string;
  /** Quieter, inside a card that already has a title. */
  readonly subtle?: boolean;
  /** Under the field, such as a warning about what was typed. */
  readonly children?: ReactNode;
}

export function TextField(props: TextFieldProps) {
  const { label, hint, prefix, value, onChange, subtle, children, ...input } = props;
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <label
        htmlFor={id}
        className={subtle ? 'text-lg text-muted-foreground' : 'text-xl font-semibold'}
      >
        {label}
      </label>
      {hint && (
        <p id={`${id}-hint`} className="-mt-1 text-md text-muted-foreground">
          {hint}
        </p>
      )}
      <div className="relative">
        {prefix && (
          <span
            aria-hidden
            className="absolute inset-y-0 left-3.5 flex items-center text-3xl text-muted-foreground"
          >
            {prefix}
          </span>
        )}
        <Input
          id={id}
          aria-describedby={hint && `${id}-hint`}
          value={value}
          onChange={(event) => {
            onChange(event.target.value);
          }}
          className={prefix && 'pl-13'}
          {...input}
        />
      </div>
      {children}
    </div>
  );
}
