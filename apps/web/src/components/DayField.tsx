import { addDays, type LocalDate } from '@family-herd/domain/herd';
import { useState } from 'react';

import { dayAndMonth } from '@/herd/dates';
import { useHerd } from '@/herd/herd-context';

import { type Choice, ChoiceGroup } from './ChoiceGroup';
import { Input } from './ui/input';

type Day = 'today' | 'yesterday' | 'other';

interface DayFieldProps {
  readonly legend: string;
  /** The only question of a step: one day below the other, with its date. */
  readonly large?: boolean;
  /** Null while "Outro dia" has no date. */
  readonly value: LocalDate | null;
  readonly onChange: (value: LocalDate | null) => void;
}

export function DayField({ legend, large, value, onChange }: DayFieldProps) {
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
  const days: readonly (Choice<Day> & { readonly details: string })[] = [
    { value: 'today', label: 'Hoje', details: dayAndMonth(today) },
    { value: 'yesterday', label: 'Ontem', details: dayAndMonth(yesterday) },
    { value: 'other', label: 'Outro dia', details: 'escolher no calendário' },
  ];
  return (
    <div className="flex flex-col gap-3.5">
      <ChoiceGroup
        legend={legend}
        choices={large ? days : days.map(({ value: id, label }) => ({ value: id, label }))}
        value={day}
        onChange={pick}
        large={large}
        columns={large ? 1 : 3}
      />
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
