import { render } from '@testing-library/react';
import { vi } from 'vitest';

import { App } from '@/App';

/** Opens the whole app at an address, with the sample herd on the day of the design. */
export function openApp(address: string) {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 14, 8) });
  window.history.replaceState(null, '', address);
  return render(<App />);
}
