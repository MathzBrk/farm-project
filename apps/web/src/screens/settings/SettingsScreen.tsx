import { MemberInitial } from '@/components/MemberInitial';
import { Button } from '@/components/ui/button';
import { animalCount } from '@/herd/animal-labels';
import { isOnFarm } from '@/herd/animal-view';
import { useHerd } from '@/herd/herd-context';

/** "Ajustes": the farm, who uses the app and whether the family already has the records. */
export function SettingsScreen() {
  const { farm, animals, members, member } = useHerd();
  const onFarm = animals.filter(isOnFarm);
  return (
    <div className="flex flex-col gap-4.5 px-5 pt-6 pb-7">
      <h1 className="text-7xl font-bold tracking-tight">Ajustes</h1>
      <Sending />
      <section className="flex flex-col gap-1.5 rounded-lg border p-4">
        <h2 className="text-3xl font-semibold">{farm.name}</h2>
        <p className="text-lg text-muted-foreground">
          {animalCount(onFarm.length)} ·{' '}
          {members.length === 1 ? '1 pessoa usando' : `${String(members.length)} pessoas usando`}
        </p>
      </section>
      <section>
        <h2 className="mb-2 text-xl font-semibold">Quem usa</h2>
        <ul>
          {members.map(({ id, name }) => (
            <li key={id} className="flex min-h-14 items-center gap-3 text-2xl font-semibold">
              <MemberInitial name={name} isCurrent={id === member.id} className="size-11 text-lg" />
              <p>
                {name}
                {id === member.id && (
                  <span className="font-normal text-muted-foreground"> (este celular)</span>
                )}
              </p>
            </li>
          ))}
        </ul>
        <p className="pt-2 text-muted-foreground">O nome fica em cada registro.</p>
      </section>
    </div>
  );
}

function Sending() {
  const { sending, sendNow } = useHerd();
  return (
    <section className="flex flex-col gap-2.5 rounded-lg border p-4">
      <h2 className="text-3xl font-semibold">Envio para a família</h2>
      <div role="status" className="text-xl">
        {sending.status === 'failed' && (
          <p className="font-semibold text-destructive-foreground">
            Não deu para enviar agora, mas nada se perdeu. Vamos tentar de novo quando tiver
            internet.
          </p>
        )}
        {sending.status === 'sending' && <p>Enviando…</p>}
        {sending.status === 'waiting' && <p>{waitingText(sending.count)}</p>}
        {sending.status === 'sent' && <p>Tudo enviado.</p>}
      </div>
      {sending.status !== 'sent' && (
        <Button size="lg" disabled={sending.status === 'sending'} onClick={sendNow}>
          Enviar agora
        </Button>
      )}
    </section>
  );
}

const waitingText = (count: number) =>
  count === 1
    ? '1 registro ainda não foi para os outros celulares. Vai sozinho quando tiver internet.'
    : `${String(count)} registros ainda não foram para os outros celulares. Vão sozinhos quando tiver internet.`;
