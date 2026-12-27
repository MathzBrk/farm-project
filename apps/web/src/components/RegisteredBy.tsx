import { useHerd } from '@/herd/herd-context';

import { MemberInitial } from './MemberInitial';

/** Who recorded something. The person on this phone has the darker circle. */
export function RegisteredBy({ memberId }: { readonly memberId: string }) {
  const { member, memberName } = useHerd();
  const name = memberName(memberId);
  return (
    <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
      <MemberInitial
        name={name}
        isCurrent={memberId === member.id}
        className="size-5 text-2xs font-bold"
      />
      {name}
    </p>
  );
}
