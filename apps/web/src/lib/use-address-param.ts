import { useSearchParams } from 'react-router';

/**
 * A value kept in the address, so going back finds the screen as it was. Changing it replaces the
 * address: the back button leaves the screen instead of undoing letter by letter.
 */
export function useAddressParam(name: string): [string, (value: string) => void] {
  const [params, setParams] = useSearchParams();
  const setValue = (value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(name, value);
    else next.delete(name);
    setParams(next, { replace: true });
  };
  return [params.get(name) ?? '', setValue];
}
