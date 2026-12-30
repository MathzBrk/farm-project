import { FAMILY_APP } from './addresses';

const ACTION =
  'flex min-h-12 items-center px-2.5 font-semibold underline underline-offset-3 outline-none focus-visible:ring-3 focus-visible:ring-background/60';

/** Always on top, so nobody takes the invented farm for a real one. */
export function DemoBar({ onStartOver }: { readonly onStartOver: () => void }) {
  return (
    <aside
      aria-label="Demonstração"
      className="mx-auto flex max-w-lg flex-wrap items-center justify-between bg-foreground pr-2 pl-5 text-md text-background"
    >
      <p className="py-1">Fazenda de demonstração</p>
      <div className="flex">
        <button type="button" onClick={onStartOver} className={ACTION}>
          Recomeçar
        </button>
        <a href={FAMILY_APP} className={ACTION}>
          Sair
        </a>
      </div>
    </aside>
  );
}
