import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useSimulatedSending } from './use-simulated-sending';

/** Longer than the simulated sending. */
const A_WHILE = 3000;
const ONE_RECORD = { count: 1, photoCount: 0 };

describe('useSimulatedSending', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('still says that it failed after a new record', () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    const { result } = renderHook(() => useSimulatedSending(2));
    act(() => {
      result.current.sendNow();
      vi.advanceTimersByTime(A_WHILE);
    });

    act(() => {
      result.current.addWaiting(ONE_RECORD);
    });

    expect(result.current.sending).toEqual({ status: 'failed', count: 3, photoCount: 0 });
  });

  it('has everything sent when nothing waits at the start', () => {
    const { result } = renderHook(() => useSimulatedSending(0));

    expect(result.current.sending).toEqual({ status: 'sent', count: 0, photoCount: 0 });
  });

  it('leaves for the next sending what was recorded during one', () => {
    const { result } = renderHook(() => useSimulatedSending(2));
    act(() => {
      result.current.sendNow();
      result.current.addWaiting(ONE_RECORD);
    });

    act(() => {
      vi.advanceTimersByTime(A_WHILE);
    });

    expect(result.current.sending).toEqual({ status: 'waiting', count: 1, photoCount: 0 });
  });

  it('waits again after a record made when everything was sent', () => {
    const { result } = renderHook(() => useSimulatedSending(0));
    act(() => {
      result.current.sendNow();
      vi.advanceTimersByTime(A_WHILE);
    });

    act(() => {
      result.current.addWaiting(ONE_RECORD);
    });

    expect(result.current.sending).toEqual({ status: 'waiting', count: 1, photoCount: 0 });
  });
});
