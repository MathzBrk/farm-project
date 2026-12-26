import { type ComponentProps, type ReactNode, useId } from 'react';

import { Input } from './ui/input';

interface TextFieldProps extends Pick<ComponentProps<'input'>, 'inputMode' | 'placeholder'> {
  readonly label: string;
  readonly value: string;
  readonly onChange: (value: string) => void;
  /** Quieter, inside a card that already has a title. */
  readonly subtle?: boolean;
  /** Under the field, such as a warning about what was typed. */
  readonly children?: ReactNode;
}

export function TextField({ label, value, onChange, subtle, children, ...input }: TextFieldProps) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <label
        htmlFor={id}
        className={subtle ? 'text-lg text-muted-foreground' : 'text-xl font-semibold'}
      >
        {label}
      </label>
      <Input
        id={id}
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
        }}
        {...input}
      />
      {children}
    </div>
  );
}
