import { cn } from 'cn';
import { Calendar, House, List, type LucideIcon, SlidersHorizontal } from 'lucide-react';
import { Link, Outlet, useLocation } from 'react-router';

import { useHerd } from '@/herd/herd-context';

interface Tab {
  readonly label: string;
  readonly to: string;
  readonly icon: LucideIcon;
  /** The start of every address that belongs to this tab. */
  readonly sections: readonly string[];
}

const SETTINGS = 'Ajustes';

const TABS: readonly Tab[] = [
  { label: 'Início', to: '/', icon: House, sections: ['', 'search'] },
  { label: 'Animais', to: '/animals', icon: List, sections: ['animals'] },
  { label: 'Eventos', to: '/events', icon: Calendar, sections: ['events'] },
  { label: SETTINGS, to: '/settings', icon: SlidersHorizontal, sections: ['settings'] },
];

/** The screens with the tabs at the bottom. Forms stay out of it, so nothing distracts from them. */
export function AppLayout() {
  const attention = useAttention();
  const section = useLocation().pathname.split('/')[1] ?? '';
  return (
    <div className="mx-auto flex min-h-dvh max-w-lg flex-col">
      <main className="flex flex-1 flex-col">
        <Outlet />
      </main>
      <nav
        aria-label="Principal"
        className="sticky bottom-0 z-10 flex border-t bg-background px-2 pt-2 pb-5"
      >
        {TABS.map(({ label, to, icon: Icon, sections }) => {
          const isCurrent = sections.includes(section);
          const mark = label === SETTINGS ? attention : null;
          return (
            <Link
              key={to}
              to={to}
              aria-current={isCurrent ? 'page' : undefined}
              className={cn(
                'flex min-h-14 flex-1 flex-col items-center justify-center gap-1 rounded-lg text-[length:min(var(--text-xs),4vw)] font-semibold text-muted-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
                isCurrent && 'text-soft-foreground',
              )}
            >
              <span className="relative">
                <Icon aria-hidden className="size-5.5" />
                {mark !== null && (
                  <span className="absolute -top-1 -right-1.5 size-2.5 rounded-full border-2 border-background bg-[#dc2626]" />
                )}
              </span>
              {label}
              {mark !== null && <span className="sr-only">, {mark}</span>}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}

/** Why the person should open the settings, or null: waiting for the internet is normal. */
function useAttention(): string | null {
  const { sending, notices } = useHerd();
  if (sending.status === 'signed-out') return 'precisa de um código novo';
  if (sending.status === 'failed') return 'não deu para enviar';
  return notices.length > 0 ? 'tem algo que não deu certo' : null;
}
