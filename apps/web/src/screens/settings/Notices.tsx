import { type RefObject, useRef } from 'react';

import { Button } from '@/components/ui/button';
import { useHerd } from '@/herd/herd-context';

interface NoticesProps {
  /** The title of the screen, which stays when the last notice goes away. */
  readonly screenTitle: RefObject<HTMLHeadingElement | null>;
}

/** What the family does not have as it was recorded. Each one stays until it is read. */
export function Notices({ screenTitle }: NoticesProps) {
  const { notices, dismissNotice } = useHerd();
  const heading = useRef<HTMLHeadingElement>(null);
  if (notices.length === 0) return null;
  return (
    <section className="flex flex-col gap-3 rounded-lg border border-destructive-border bg-destructive p-4">
      <h2 ref={heading} tabIndex={-1} className="text-3xl font-semibold outline-none">
        O que não deu certo
      </h2>
      <ul className="flex flex-col gap-4">
        {notices.map(({ id, title, reason }) => (
          <li key={id} className="flex flex-col gap-2">
            <p className="text-xl font-semibold wrap-anywhere">{title}</p>
            <p className="text-lg">{reason}</p>
            <Button
              variant="outline"
              onClick={() => {
                dismissNotice(id);
                // This button goes away: whoever hears the screen goes on from what stays.
                const next = notices.length > 1 ? heading : screenTitle;
                next.current?.focus();
              }}
            >
              Entendi<span className="sr-only">: {title}</span>
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}
