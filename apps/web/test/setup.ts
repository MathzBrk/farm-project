import '@testing-library/jest-dom/vitest';
// The database of the browser, which jsdom does not have.
import 'fake-indexeddb/auto';

import { cleanup } from '@testing-library/react';
import { toast } from 'sonner';
import { afterEach, vi } from 'vitest';

// Testing Library only cleans up automatically when Vitest globals are on; they are off here.
afterEach(() => {
  cleanup();
  // The messages live outside the screen, so the next test would still show them.
  toast.dismiss();
  vi.useRealTimers();
});

// jsdom does not lay out pages, so it has no scrolling.
window.scrollTo = () => undefined;
