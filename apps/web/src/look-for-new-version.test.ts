import { beforeAll, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';

import { lookForNewVersionOnReturn } from './look-for-new-version';

const update = vi.fn<() => Promise<void>>();

/** The app goes to the background, or comes back to the screen. */
function becomes(visibility: DocumentVisibilityState): void {
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(visibility);
  document.dispatchEvent(new Event('visibilitychange'));
}

describe('lookForNewVersionOnReturn', () => {
  beforeAll(() => {
    lookForNewVersionOnReturn();
  });
  beforeEach(() => {
    update.mockReset().mockResolvedValue();
    const getRegistration = () => Promise.resolve({ update });
    Object.defineProperty(navigator, 'serviceWorker', {
      value: { getRegistration },
      configurable: true,
    });
    onTestFinished(() => {
      Reflect.deleteProperty(navigator, 'serviceWorker');
      vi.restoreAllMocks();
    });
  });

  it('looks when the app comes back to the screen', async () => {
    becomes('visible');

    await vi.waitFor(() => {
      expect(update).toHaveBeenCalledOnce();
    });
  });

  it('does not look when the app goes to the background', async () => {
    becomes('hidden');

    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(update).not.toHaveBeenCalled();
  });
});
