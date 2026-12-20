import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { logger } from '../lib/logger';
import { ErrorBoundary } from './ErrorBoundary';

vi.mock('../lib/logger', () => ({ logger: { error: vi.fn() } }));

function Boom(): never {
  throw new Error('kaboom');
}

describe('ErrorBoundary', () => {
  it('renders its children when nothing fails', () => {
    render(
      <ErrorBoundary>
        <p>all good</p>
      </ErrorBoundary>,
    );

    expect(screen.getByText('all good')).toBeInTheDocument();
  });

  it('shows the fallback and logs when a child throws', () => {
    // React reports caught render errors on console.error; keep test output clean
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    render(
      <ErrorBoundary>
        <Boom />
      </ErrorBoundary>,
    );

    expect(screen.getByRole('alert')).toHaveTextContent('Something went wrong');
    expect(vi.mocked(logger.error)).toHaveBeenCalledWith(
      'render error',
      expect.objectContaining({ message: 'kaboom' }),
    );
    consoleError.mockRestore();
  });
});
