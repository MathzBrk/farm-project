import { cn } from 'cn';

import { useHerd } from '@/herd/herd-context';

/** Who recorded something. The person on this phone has the darker circle. */
export function RegisteredBy({ memberId }: { readonly memberId: string }) {
  const { member, memberName } = useHerd();
  const name = memberName(memberId);
  return (
    <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
      <span
        aria-hidden
        className={cn(
          'flex size-5 shrink-0 items-center justify-center rounded-full text-2xs font-bold',
          memberId === member.id
            ? 'bg-primary text-primary-foreground'
            : 'bg-[#e6f0e2] text-soft-foreground',
        )}
      >
        {name.charAt(0)}
      </span>
      {name}
    </p>
  );
}
