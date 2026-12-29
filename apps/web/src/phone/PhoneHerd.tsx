import { type ReactNode, useEffect, useMemo, useState, useSyncExternalStore } from 'react';

import type { PhotosHere } from '@/herd/animal-view';
import { type Herd, HerdContext } from '@/herd/herd-context';
import { readHerd } from '@/herd/herd-reading';
import { noticeOf } from '@/herd/notices';
import { useToday } from '@/herd/use-today';
import { ENTRY_ADDRESS, EntryScreen } from '@/screens/entry/EntryScreen';

import { FirstPull } from './FirstPull';
import type { Phone, PhoneState } from './phone';

const NO_PHOTOS: PhotosHere = { small: new Map(), isReceiving: false };

interface PhoneHerdProps {
  readonly phone: Phone;
  readonly children: ReactNode;
}

/**
 * Gives the screens the records of this phone, and sends and receives them. Until someone enters
 * and the farm arrives there is nothing to show, so another screen takes their place.
 */
export function PhoneHerd({ phone, children }: PhoneHerdProps) {
  const state = useSyncExternalStore(phone.subscribe, phone.getSnapshot);
  const [isEntering, setIsEntering] = useState(() => window.location.pathname === ENTRY_ADDRESS);
  useSyncTriggers(phone);
  const { isOpen, session, herd } = state;
  if (!isOpen) return null;
  // Without a session and without a farm, only a new code can bring the animals.
  const canShow = session !== null && (session.token !== null || herd !== null);
  if (isEntering || !canShow) {
    const goToApp = () => {
      window.history.replaceState(null, '', '/');
      setIsEntering(false);
    };
    return (
      <EntryScreen
        signIn={(request) => phone.signIn(request)}
        onEntered={goToApp}
        onClose={canShow ? goToApp : null}
      />
    );
  }
  if (!herd) {
    return (
      <FirstPull
        isTrying={state.sending.status === 'sending'}
        onRetry={() => void phone.sync({ isAsked: true })}
      />
    );
  }
  return (
    <HerdOfPhone phone={phone} state={{ ...state, session, herd }}>
      {children}
    </HerdOfPhone>
  );
}

type FullState = PhoneState & {
  readonly [K in 'session' | 'herd']: NonNullable<PhoneState[K]>;
};

function HerdOfPhone(props: PhoneHerdProps & { readonly state: FullState }) {
  const { phone, children, state } = props;
  const { session, herd: data, recentIds, notices, sending } = state;
  const today = useToday();
  const reading = useMemo(
    () => readHerd(data, { today, photosHere: NO_PHOTOS, recentIds }),
    [data, today, recentIds],
  );
  const actions = useMemo(() => actionsOf(phone), [phone]);
  const herd = useMemo<Herd>(
    () => ({
      ...reading,
      ...actions,
      member: session.person,
      sending,
      notices: notices.map((notice) => noticeOf(notice, today)),
    }),
    [reading, actions, session, sending, notices, today],
  );
  return <HerdContext value={herd}>{children}</HerdContext>;
}

const actionsOf = (phone: Phone) => ({
  takesPhotos: false,
  sendNow: () => void phone.sync({ isAsked: true }),
  dismissNotice: (noticeId: number) => void phone.dismiss(noticeId),
  markOpened: (animalId: string) => void phone.markOpened(animalId),
  readPhoto: () => Promise.resolve(null),
  check: phone.check.bind(phone),
  record: (operations: Parameters<Phone['record']>[0]) => phone.record(operations),
});

/** When the app opens, comes back to the screen or gets the internet back. */
function useSyncTriggers(phone: Phone): void {
  const [failure, setFailure] = useState<{ readonly error: unknown } | null>(null);
  useEffect(() => {
    const sync = () => void phone.sync();
    const syncIfVisible = () => {
      if (document.visibilityState === 'visible') sync();
    };
    phone.open().catch((error: unknown) => {
      setFailure({ error });
    });
    // Not after opening: the first screen would say, for a moment, that the animals did not come.
    sync();
    window.addEventListener('online', sync);
    document.addEventListener('visibilitychange', syncIfVisible);
    return () => {
      window.removeEventListener('online', sync);
      document.removeEventListener('visibilitychange', syncIfVisible);
    };
  }, [phone]);
  // The records cannot be read: the error boundary asks to open the app again.
  if (failure) throw failure.error;
}
