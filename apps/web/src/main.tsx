import './styles/globals.css';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { App } from './App';
import { ErrorBoundary } from './components/ErrorBoundary';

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
      <App />
    </ErrorBoundary>
  </StrictMode>,
);
