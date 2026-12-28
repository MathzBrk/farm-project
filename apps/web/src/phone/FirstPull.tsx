import { Button } from '@/components/ui/button';

interface FirstPullProps {
  readonly isTrying: boolean;
  readonly onRetry: () => void;
}

/** Between entering and having the animals on the phone for the first time. */
export function FirstPull({ isTrying, onRetry }: FirstPullProps) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col justify-center gap-5 p-5 text-center">
      <div role="status" className="flex flex-col gap-3">
        <h1 className="text-5xl font-bold">
          {isTrying ? 'Buscando os animais…' : 'Ainda não deu para buscar os animais'}
        </h1>
        {!isTrying && (
          <p className="text-xl text-muted-foreground">
            Só nesta primeira vez o celular precisa de internet. Depois o aplicativo abre sem ela.
          </p>
        )}
      </div>
      {!isTrying && (
        <Button size="lg" onClick={onRetry}>
          Tentar de novo
        </Button>
      )}
    </main>
  );
}
