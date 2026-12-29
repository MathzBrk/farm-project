import { type RefObject, useEffect, useRef } from 'react';

/** The phone can still be saving when the person goes back to another screen. */
export function useIsOnScreen(): RefObject<boolean> {
  const isOnScreen = useRef(false);
  useEffect(() => {
    isOnScreen.current = true;
    return () => {
      isOnScreen.current = false;
    };
  }, []);
  return isOnScreen;
}
