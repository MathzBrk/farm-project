import { ChevronRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';

interface PictureRowProps {
  /** Where a tap goes. Without it, the row only informs. */
  readonly to?: string | undefined;
  readonly picture: ReactNode;
  /** Small, above the title: what this animal is here, such as "Mãe". */
  readonly caption: string;
  readonly title: string;
  readonly details?: string;
}

export function PictureRow({ to, picture, caption, title, details }: PictureRowProps) {
  const content = (
    <>
      {picture}
      <div className="min-w-0 flex-1">
        <p className="text-sm text-muted-foreground">{caption}</p>
        <p className="text-xl font-semibold">{title}</p>
        {details && <p className="text-sm text-muted-foreground">{details}</p>}
      </div>
    </>
  );
  return (
    <li className="border-b">
      {to === undefined ? (
        <div className="flex items-center gap-3 py-3">{content}</div>
      ) : (
        <Link
          to={to}
          className="flex items-center gap-3 rounded-md py-3 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          {content}
          <ChevronRight aria-hidden className="size-5 shrink-0 text-[#a1a1aa]" />
        </Link>
      )}
    </li>
  );
}
