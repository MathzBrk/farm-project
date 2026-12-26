import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router';

import { FormHeader } from '@/components/FormHeader';
import { Button } from '@/components/ui/button';
import { useGoBack } from '@/lib/use-go-back';
import { useFormAnimal } from '@/screens/record/use-recording';

const EVENTS = [
  { event: 'insemination', label: 'Inseminação' },
  { event: 'pregnancy', label: 'Ficou prenhe' },
  { event: 'calving', label: 'Deu cria' },
  { event: 'weaning', label: 'Desmamou' },
] as const;

/** What to copy from the old notebook. Each one asks for the date written there. */
export function NotebookMenu() {
  const animal = useFormAnimal();
  const close = useGoBack(`/animals/${animal.id}`);
  const events = EVENTS.filter(
    ({ event }) => event !== 'weaning' || animal.records.weaning === null,
  );
  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col gap-3.5 px-5 pt-5 pb-6">
      <FormHeader
        animal={animal}
        caption={animal.label}
        title="Passar do caderno"
        onClose={close}
        closeLabel="Fechar"
      />
      <p className="text-xl text-[#3f3f46]">
        O que você quer anotar? Depois é só colocar a data que está no caderno.
      </p>
      <ul className="flex flex-col gap-3.5">
        {events.map(({ event, label }) => (
          <li key={event}>
            <Button
              asChild
              variant="outline"
              className="min-h-16 w-full justify-between px-5 text-xl shadow-none"
            >
              {/* In the place of this menu, so saving goes back to the profile. */}
              <Link to={`/animals/${animal.id}/notebook/${event}`} replace>
                {label}
                <ChevronRight aria-hidden className="text-[#a1a1aa]" />
              </Link>
            </Button>
          </li>
        ))}
      </ul>
    </main>
  );
}
