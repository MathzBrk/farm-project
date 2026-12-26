import { useEffect } from 'react';
import { NavigationType, useLocation, useNavigationType } from 'react-router';

/** A new screen starts at the top. Going back keeps the place, which the browser remembers. */
export function ScrollToTop() {
  const { pathname } = useLocation();
  const isGoingBack = useNavigationType() === NavigationType.Pop;

  useEffect(() => {
    if (!isGoingBack) window.scrollTo(0, 0);
  }, [pathname, isGoingBack]);

  return null;
}
