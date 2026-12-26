import '@testing-library/jest-dom/vitest';

import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

// Testing Library only cleans up automatically when Vitest globals are on; they are off here.
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

// jsdom does not lay out pages, so it has no scrolling.
window.scrollTo = () => undefined;
