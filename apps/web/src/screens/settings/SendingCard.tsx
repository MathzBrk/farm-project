import { Button } from '@/components/ui/button';
import { type Sending, useHerd, type Waiting } from '@/herd/herd-context';
import { waitingLabel } from '@/herd/waiting-label';
import { ENTRY_ADDRESS } from '@/screens/entry/EntryScreen';

/** Whether the family already has the records and photos of this phone, and this phone those of the family. */
export function SendingCard() {
  const { sending } = useHerd();
  const isTrouble = sending.status === 'failed' || sending.status === 'signed-out';
  return (
    <section className="flex flex-col gap-2.5 rounded-lg border p-4">
      <h2 className="text-3xl font-semibold">Envio para a família</h2>
      <div role="status" className="text-xl">
        <p className={isTrouble ? 'font-semibold text-destructive-foreground' : undefined}>
          {sendingText(sending)}
        </p>
      </div>
      <SendingButton sending={sending} />
    </section>
  );
}

function SendingButton({ sending: { status, count, photoCount } }: { readonly sending: Sending }) {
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
  if (count + photoCount === 0 && status !== 'not-received') return null;
  return (
    <Button size="lg" disabled={status === 'sending'} onClick={sendNow}>
      {status === 'not-received' ? 'Buscar agora' : 'Enviar agora'}
    </Button>
  );
}

function sendingText(sending: Sending): string {
  const total = sending.count + sending.photoCount;
  switch (sending.status) {
    case 'sent':
      return 'Tudo enviado.';
    case 'waiting':
      return waitingText(sending, total);
    case 'sending':
      return total === 0 ? 'Buscando as novidades da família…' : 'Enviando…';
    case 'failed':
      return failedText(sending);
    case 'not-received':
      return 'Não deu para buscar as novidades da família agora. Vamos tentar de novo.';
    case 'signed-out':
      return `Este celular precisa de um código novo para falar com a família. Nada se perdeu${waitingHere(sending, total)}.`;
  }
}

function waitingText(waiting: Waiting, total: number): string {
  const what = `${recordsSent(waiting)}${waitingLabel(waiting)}`;
  return total === 1
    ? `${what} ainda não foi para os outros celulares. Vai sozinha quando tiver internet.`
    : `${what} ainda não foram para os outros celulares. Vão sozinhas quando tiver internet.`;
}

function failedText(waiting: Waiting): string {
  const photos = waiting.count === 0 ? `${waitingLabel(waiting)} ` : '';
  return `${recordsSent(waiting)}Não deu para enviar ${photos}agora, mas nada se perdeu. Vamos tentar de novo quando tiver internet.`;
}

/** Only photos wait, and they may take long: the records are already with the family. */
const recordsSent = ({ count }: Waiting): string => (count === 0 ? 'Anotações enviadas. ' : '');

function waitingHere(waiting: Waiting, total: number): string {
  if (total === 0) return '';
  return `: ${waitingLabel(waiting)} ${total === 1 ? 'espera' : 'esperam'} aqui`;
}
