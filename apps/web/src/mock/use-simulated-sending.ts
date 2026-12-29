import { useCallback, useEffect, useRef, useState } from 'react';

import type { Sending, Waiting } from '@/herd/herd-context';

const SENDING_MS = 1800;
const NOTHING: Waiting = { count: 0, photoCount: 0 };
const ONE_RECORD: Waiting = { count: 1, photoCount: 0 };

const sum = (a: Waiting, b: Waiting): Waiting => ({
  count: a.count + b.count,
  photoCount: a.photoCount + b.photoCount,
});

/** Pretends to send the records to the family. It fails when the phone has no internet. */
export function useSimulatedSending(initialCount: number) {
  const [sending, setSending] = useState<Sending>({
    status: 'waiting',
    count: initialCount,
    photoCount: 0,
  });
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** Recorded after the sending started, so they are not in it. */
  const late = useRef(NOTHING);

  const addWaiting = useCallback((added: Waiting = ONE_RECORD) => {
    late.current = sum(late.current, added);
    setSending(({ status, ...before }) => ({
      status: status === 'sent' ? 'waiting' : status,
      ...sum(before, added),
    }));
  }, []);

  const sendNow = useCallback(() => {
    clearTimeout(timer.current);
    late.current = NOTHING;
    setSending((before) => ({ ...before, status: 'sending' }));
    timer.current = setTimeout(() => {
      const left = late.current;
      setSending((before) => {
        if (!navigator.onLine) return { ...before, status: 'failed' };
        return { ...left, status: left.count + left.photoCount === 0 ? 'sent' : 'waiting' };
      });
    }, SENDING_MS);
  }, []);

  useEffect(
    () => () => {
      clearTimeout(timer.current);
    },
    [],
  );

  const hasSomethingToSend = sending.status === 'waiting' || sending.status === 'failed';
  useEffect(() => {
    if (!hasSomethingToSend) return undefined;
    window.addEventListener('online', sendNow);
    return () => {
      window.removeEventListener('online', sendNow);
    };
  }, [hasSomethingToSend, sendNow]);

  return { sending, addWaiting, sendNow };
}
