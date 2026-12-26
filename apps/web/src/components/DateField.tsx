import type { LocalDate } from '@family-herd/domain/herd';

import { useHerd } from '@/herd/herd-context';

import { Input } from './ui/input';

interface DateFieldProps {
  readonly label: string;
  /** Null while there is no whole date. */
  readonly value: LocalDate | null;
  readonly onChange: (value: LocalDate | null) => void;
}

/** A date up to today, with its question above. */
export function DateField(props: DateFieldProps) {
  return (
    <label className="flex flex-col gap-3.5 text-xl font-semibold">
      {props.label}
      <DateInput {...props} />
    </label>
  );
}

/** Only the field, for when the question is already on the screen. */
export function DateInput({ label, value, onChange }: DateFieldProps) {
  const { today } = useHerd();
  return (
    <Input
      type="date"
      aria-label={label}
      max={today}
      value={value ?? ''}
      onChange={(event) => {
        onChange(event.target.value || null);
      }}
      className="font-normal"
    />
  );
}
