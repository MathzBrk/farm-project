import { Button } from '@/components/ui/button';
import { useHerd } from '@/herd/herd-context';

/** What the family does not have as it was recorded. Each one stays until it is read. */
export function Notices() {
  const { notices, dismissNotice } = useHerd();
  if (notices.length === 0) return null;
  return (
    <section className="flex flex-col gap-3 rounded-lg border border-destructive-border bg-destructive p-4">
      <h2 className="text-3xl font-semibold">O que não deu certo</h2>
      <ul className="flex flex-col gap-4">
        {notices.map(({ id, title, reason }) => (
          <li key={id} className="flex flex-col gap-2">
            <p className="text-xl font-semibold">{title}</p>
            <p className="text-lg">{reason}</p>
            <Button
              variant="outline"
              onClick={() => {
                dismissNotice(id);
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
