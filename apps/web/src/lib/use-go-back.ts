import { useNavigate } from 'react-router';

/**
 * Goes back like the button of the phone, so searches, filters and tabs stay as they were.
 * `fallback` is where to go when the app was opened at this address, with nothing to go back to.
 */
export function useGoBack(fallback: string): () => void {
  const navigate = useNavigate();
  return () => {
    void (isFirstScreen() ? navigate(fallback, { replace: true }) : navigate(-1));
  };
}

/**
 * React Router numbers each step in the browser's history. The number survives a search that
 * replaces the address while the person types, which a new key for each address does not.
 */
const isFirstScreen = () => {
  const state = window.history.state as { readonly idx?: number } | null;
  return (state?.idx ?? 0) === 0;
};
