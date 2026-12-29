import { useState } from 'react';
import { toast } from 'sonner';

import { NO_SPACE_MESSAGE, NOT_SAVED_MESSAGE } from '@/herd/error-messages';
import type { Herd } from '@/herd/herd-context';
import { useIsOnScreen } from '@/lib/use-is-on-screen';

interface Save {
  /** The ids of the photos. Others may fit, so choosing another takes `isTooLarge` away. */
  readonly photoKey: string;
  /** Shown after saving. */
  readonly message: string;
  /** The next screen already says it: the message is only for who left before the end. */
  readonly nextScreenSaysIt?: boolean | undefined;
  /** Where to go after saving, unless the person already left the form. */
  readonly leave: () => void;
}

/** Writes on the phone and tells the person how it went, also who already left the form. */
export function useSave({ photoKey, message, nextScreenSaysIt = false, leave }: Save) {
  const [isBusy, setIsBusy] = useState(false);
  const [tooLarge, setTooLarge] = useState<string | null>(null);
  const isOnScreen = useIsOnScreen();
  const save = async (write: () => ReturnType<Herd['record']>) => {
    setIsBusy(true);
    setTooLarge(null);
    const problem = await write();
    if (problem === null) {
      if (!nextScreenSaysIt || !isOnScreen.current) toast.success(message);
      // Still busy until the screen changes, so a second tap does not save it again.
      if (isOnScreen.current) leave();
      return;
    }
    setIsBusy(false);
    if (problem === 'NO_SPACE_FOR_PHOTO') {
      setTooLarge(photoKey);
      // The form says it, to who is still there.
      if (!isOnScreen.current) toast.error(NO_SPACE_MESSAGE);
    }
    if (problem === 'NOT_SAVED') toast.error(NOT_SAVED_MESSAGE);
  };
  return { isBusy, isTooLarge: tooLarge === photoKey, save };
}
