import { vi } from 'vitest';

/** The address the app opens at, on the day of the design: the sample herd is always the same. */
export function startAt(address: string): void {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 14, 8) });
  window.history.replaceState(null, '', address);
}
