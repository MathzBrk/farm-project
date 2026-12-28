import { Button } from '@/components/ui/button';
import { type Sending, useHerd } from '@/herd/herd-context';
import { noteCount } from '@/herd/notes';
import { ENTRY_ADDRESS } from '@/screens/entry/EntryScreen';

/** Whether the family already has the records of this phone, and this phone those of the family. */
export function SendingCard() {
  const { sending } = useHerd();
  const isTrouble = sending.status === 'failed' || sending.status === 'signed-out';
  return (
    <section className="flex flex-col gap-2.5 rounded-lg border p-4">
      <h2 className="text-3xl font-semibold">Envio para a família</h2>
      <div role="status" className="text-xl">
        <p className={isTrouble ? 'font-semibold text-destructive-foreground' : undefined}>
          {TEXTS[sending.status](sending.count)}
        </p>
      </div>
      <SendingButton sending={sending} />
    </section>
  );
}

function SendingButton({ sending: { status, count } }: { readonly sending: Sending }) {
  const { sendNow } = useHerd();
  if (status === 'signed-out') {
    return (
      <Button asChild size="lg">
        {/* Not a `Link`: who enters is asked before the app, and outside its routes. */}
        <a href={ENTRY_ADDRESS}>Usar um código novo</a>
      </Button>
    );
  }
  // With nothing to send there is nothing to ask for, unless the news did not come.
  if (count === 0 && status !== 'not-received') return null;
  return (
    <Button size="lg" disabled={status === 'sending'} onClick={sendNow}>
      {status === 'not-received' ? 'Buscar agora' : 'Enviar agora'}
    </Button>
  );
}

const TEXTS: Record<Sending['status'], (count: number) => string> = {
  sent: () => 'Tudo enviado.',
  waiting: (count) =>
    count === 1
      ? '1 anotação ainda não foi para os outros celulares. Vai sozinha quando tiver internet.'
      : `${noteCount(count)} ainda não foram para os outros celulares. Vão sozinhas quando tiver internet.`,
  sending: (count) => (count === 0 ? 'Buscando as novidades da família…' : 'Enviando…'),
  failed: () =>
    'Não deu para enviar agora, mas nada se perdeu. Vamos tentar de novo quando tiver internet.',
  'not-received': () => 'Não deu para buscar as novidades da família agora. Vamos tentar de novo.',
  'signed-out': (count) =>
    `Este celular precisa de um código novo para falar com a família. Nada se perdeu${waitingHere(count)}.`,
};

function waitingHere(count: number): string {
  if (count === 0) return '';
  return `: ${noteCount(count)} ${count === 1 ? 'espera' : 'esperam'} aqui`;
}
