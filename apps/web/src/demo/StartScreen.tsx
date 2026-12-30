import { ChevronLeft, ChevronRight } from 'lucide-react';

import { Button } from '@/components/ui/button';

import { FAMILY_APP, START } from './addresses';
import { ANIMAL } from './demo-ids';
import { smallPhotoOf } from './demo-photos';
import { PhotoCredits } from './PhotoCredits';

const CHOICES = [
  {
    address: START.estrela,
    title: 'A história da Estrela',
    details: 'Inseminações, fotos e quem anotou',
    photo: smallPhotoOf(ANIMAL.estrela),
  },
  {
    address: START.calving,
    title: 'Como se anota um parto',
    details: 'Do bezerro novo até a foto dele',
    photo: smallPhotoOf(ANIMAL.pintada),
  },
  {
    address: START.due,
    title: 'Quem vai parir logo',
    details: 'A previsão de cada vaca prenhe',
    photo: smallPhotoOf(ANIMAL.flor),
  },
] as const;

interface StartScreenProps {
  /** Opens the app at this address. */
  readonly onStart: (address: string) => void;
}

/** The first thing a visitor sees: what the app does, by example. */
export function StartScreen({ onStart }: StartScreenProps) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col gap-5 px-5 pt-4 pb-7">
      <a
        href={FAMILY_APP}
        className="flex min-h-12 items-center gap-1 self-start rounded-md text-lg font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <ChevronLeft aria-hidden className="size-5.5" />
        Voltar
      </a>
      <header className="flex flex-col gap-2.5">
        <h1 className="text-8xl leading-tight font-bold tracking-tight">
          O que você quer ver primeiro?
        </h1>
        <p className="text-lg text-muted-foreground">
          Esta fazenda é de mentira. Pode mexer em tudo: nada sai deste celular.
        </p>
      </header>
      <ul className="flex flex-col gap-3">
        {CHOICES.map(({ address, title, details, photo }) => (
          <li key={address}>
            <button
              type="button"
              onClick={() => {
                onStart(address);
              }}
              className="flex w-full items-center gap-3.5 rounded-2xl border p-2.5 pr-3.5 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50 active:opacity-80"
            >
              <img src={photo} alt="" className="size-26 shrink-0 rounded-lg object-cover" />
              <span className="flex flex-1 flex-col gap-1">
                <span className="text-2xl leading-tight font-semibold">{title}</span>
                <span className="text-md text-muted-foreground">{details}</span>
              </span>
              <ChevronRight aria-hidden className="size-5 shrink-0 text-muted-foreground" />
            </button>
          </li>
        ))}
      </ul>
      <Button
        variant="outline"
        size="lg"
        onClick={() => {
          onStart(START.home);
        }}
      >
        Ir direto para o início
      </Button>
      <PhotoCredits />
    </main>
  );
}
