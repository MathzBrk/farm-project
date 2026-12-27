import { cn } from 'cn';

interface MemberInitialProps {
  readonly name: string;
  /** The person on this phone has the darker circle. */
  readonly isCurrent: boolean;
  readonly className?: string;
}

/** The first letter of who uses the app. */
export function MemberInitial({ name, isCurrent, className }: MemberInitialProps) {
  return (
    <span
      aria-hidden
      className={cn(
        'flex shrink-0 items-center justify-center rounded-full',
        isCurrent ? 'bg-primary text-primary-foreground' : 'bg-[#e6f0e2] text-soft-foreground',
        className,
      )}
    >
      {name.charAt(0)}
    </span>
  );
}
