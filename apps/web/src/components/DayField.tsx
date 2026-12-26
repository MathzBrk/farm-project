import { addDays, type LocalDate } from '@family-herd/domain/herd';
import { useState } from 'react';

import { useHerd } from '@/herd/herd-context';

import { type Choice, ChoiceGroup } from './ChoiceGroup';
import { Input } from './ui/input';

type Day = 'today' | 'yesterday' | 'other';

const DAYS: readonly Choice<Day>[] = [
  { value: 'today', label: 'Hoje' },
  { value: 'yesterday', label: 'Ontem' },
  { value: 'other', label: 'Outro dia' },
];

interface DayFieldProps {
  readonly legend: string;
  /** Null while "Outro dia" has no date. */
  readonly value: LocalDate | null;
  readonly onChange: (value: LocalDate | null) => void;
}

export function DayField({ legend, value, onChange }: DayFieldProps) {
  const { today } = useHerd();
  const yesterday = addDays(today, -1);
  const [day, setDay] = useState<Day>(() => {
    if (value === today) return 'today';
    return value === yesterday ? 'yesterday' : 'other';
  });
  const pick = (picked: Day) => {
    setDay(picked);
    onChange({ today, yesterday, other: null }[picked]);
  };
  return (
    <div className="flex flex-col gap-3.5">
      <ChoiceGroup legend={legend} choices={DAYS} value={day} onChange={pick} columns={3} />
      {day === 'other' && <DateInput label={`${legend} Data`} value={value} onChange={onChange} />}
    </div>
  );
}

interface DateInputProps {
  readonly label: string;
  readonly value: LocalDate | null;
  readonly onChange: (value: LocalDate | null) => void;
}

function DateInput({ label, value, onChange }: DateInputProps) {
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
    />
  );
}
