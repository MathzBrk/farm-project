import './styles/globals.css';

import { type ReactNode, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { ErrorBoundary } from './components/ErrorBoundary';

/** Draws the app on the page. What goes in it depends on the build (see `vite.config.ts`). */
export function renderApp(app: ReactNode): void {
  const container = document.getElementById('root');
  if (!container) throw new Error('Missing #root element in index.html');

  createRoot(container).render(
    <StrictMode>
      <ErrorBoundary
        fallback={
          <p role="alert" className="p-5 text-xl">
            Alguma coisa deu errado. Feche o aplicativo e abra de novo.
          </p>
        }
      >
        {app}
      </ErrorBoundary>
    </StrictMode>,
  );
}
