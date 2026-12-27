import { useCallback, useEffect, useRef, useState } from 'react';

import type { Sending } from '@/herd/herd-context';

const SENDING_MS = 1800;

/** Pretends to send the records to the family. It fails when the phone has no internet. */
export function useSimulatedSending(initialCount: number) {
  const [sending, setSending] = useState<Sending>({ status: 'waiting', count: initialCount });
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** Recorded after the sending started, so they are not in it. */
  const lateCount = useRef(0);

  const addWaiting = useCallback(() => {
    lateCount.current += 1;
    setSending(({ status, count }) => ({
      status: status === 'sent' ? 'waiting' : status,
      count: count + 1,
    }));
  }, []);

  const sendNow = useCallback(() => {
    clearTimeout(timer.current);
    lateCount.current = 0;
    setSending(({ count }) => ({ status: 'sending', count }));
    timer.current = setTimeout(() => {
      const left = lateCount.current;
      setSending(({ count }) => {
        if (!navigator.onLine) return { status: 'failed', count };
        return { status: left === 0 ? 'sent' : 'waiting', count: left };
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
