import { type Choice, ChoiceGroup } from '@/components/ChoiceGroup';
import { PhotoField } from '@/components/PhotoField';
import { TextField } from '@/components/TextField';
import { Button } from '@/components/ui/button';

import { type CalfDraft, newCalfDraft } from './calving-draft';

const MAX_CALVES = 3;

const KINDS: readonly Choice<NonNullable<CalfDraft['kind']>>[] = [
  { value: 'F', label: 'Fêmea' },
  { value: 'M', label: 'Macho' },
  { value: 'stillborn', label: 'Nasceu morto' },
];

interface CalvesStepProps {
  readonly calves: readonly CalfDraft[];
  readonly onChange: (calves: readonly CalfDraft[]) => void;
}

export function CalvesStep({ calves, onChange }: CalvesStepProps) {
  return (
    <>
      <h2 className="pt-2 text-6xl font-bold tracking-tight">Como é o bezerro?</h2>
      {calves.map((calf, index) => (
        <CalfCard
          key={calf.id}
          title={calves.length > 1 ? `${String(index + 1)}º bezerro` : 'Bezerro'}
          calf={calf}
          onChange={(changed) => {
            onChange(calves.map((other) => (other.id === calf.id ? changed : other)));
          }}
          onRemove={
            index > 0
              ? () => {
                  onChange(calves.filter(({ id }) => id !== calf.id));
                }
              : null
          }
        />
      ))}
      {calves.length < MAX_CALVES && (
        <Button
          variant="outline"
          className="min-h-15"
          onClick={() => {
            onChange([...calves, newCalfDraft()]);
          }}
        >
          + Nasceu mais um (gêmeos)
        </Button>
      )}
    </>
  );
}

interface CalfCardProps {
  readonly title: string;
  readonly calf: CalfDraft;
  readonly onChange: (calf: CalfDraft) => void;
  /** Null for the first one: a calving has at least one calf. */
  readonly onRemove: (() => void) | null;
}

function CalfCard({ title, calf, onChange, onRemove }: CalfCardProps) {
  return (
    <section aria-label={title} className="relative flex flex-col gap-2.5 rounded-xl border p-4">
      <ChoiceGroup
        legend={title}
        choices={KINDS}
        value={calf.kind}
        onChange={(kind) => {
          onChange({ ...calf, kind });
        }}
        columns={2}
      />
      {onRemove && (
        <Button
          variant="ghost"
          size="text"
          onClick={onRemove}
          aria-label={`Tirar o ${title}`}
          className="absolute top-1 right-3 px-2 text-md text-destructive-foreground"
        >
          Tirar
        </Button>
      )}
      {calf.kind !== 'stillborn' && (
        <>
          <TextField
            subtle
            label="Nome (se já tiver)"
            placeholder="Pode deixar em branco"
            value={calf.name}
            onChange={(name) => {
              onChange({ ...calf, name });
            }}
          />
          <PhotoField
            legend="Foto do bezerro (se quiser)"
            value={calf.photo}
            onChange={(photo) => {
              onChange({ ...calf, photo });
            }}
          />
        </>
      )}
    </section>
  );
}
