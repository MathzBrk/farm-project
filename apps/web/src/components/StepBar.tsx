import { cn } from 'cn';

export interface Step {
  /** Starts at 1. */
  readonly current: number;
  readonly count: number;
}

/** How far a form with several steps is. The words beside the title say the same. */
export function StepBar({ current, count }: Step) {
  return (
    <div aria-hidden className="flex gap-1.5">
      {Array.from({ length: count }, (_, index) => (
        <span
          key={index}
          className={cn('h-2 flex-1 rounded-full bg-border', index < current && 'bg-primary')}
        />
      ))}
    </div>
  );
}
