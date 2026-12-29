import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { Sheet, SheetClose, SheetContent, SheetTrigger } from '@/components/ui/sheet';

interface PhotoActionsProps {
  /** The family chose this photo as the main one. Without a choice, it is the latest. */
  readonly isChosenCover: boolean;
  /** One of them is being saved. */
  readonly isBusy: boolean;
  readonly onChangeCover: () => void;
  readonly onDelete: () => void;
}

/** The question starts on the way out, so a second Enter does not delete either. */
const focus = (button: HTMLButtonElement | null) => button?.focus();

/** What can be done with the photo in full screen. */
export function PhotoActions(props: PhotoActionsProps) {
  const { isChosenCover, isBusy, onChangeCover, onDelete } = props;
  const [isAsking, setIsAsking] = useState(false);
  return (
    <div className="grid shrink-0 grid-cols-[repeat(auto-fit,minmax(min(9rem,100%),1fr))] gap-2.5 px-5 pt-3 pb-6">
      <Button
        variant="outline"
        disabled={isBusy}
        onClick={onChangeCover}
        className="text-foreground"
      >
        {isChosenCover ? 'Voltar a usar a mais recente' : 'Usar como foto principal'}
      </Button>
      <Sheet open={isAsking} onOpenChange={setIsAsking}>
        <SheetTrigger asChild>
          <Button variant="destructive" disabled={isBusy}>
            Apagar foto
          </Button>
        </SheetTrigger>
        <SheetContent title="Apagar esta foto?">
          <p className="text-lg">Ela some para toda a família.</p>
          <Button
            variant="destructive"
            size="lg"
            onClick={() => {
              setIsAsking(false);
              onDelete();
            }}
          >
            Apagar foto
          </Button>
          {/* Last, where the button that opened this is: a double tap must not delete unread. */}
          <SheetClose asChild>
            <Button ref={focus} variant="outline" size="lg">
              Cancelar
            </Button>
          </SheetClose>
        </SheetContent>
      </Sheet>
    </div>
  );
}
