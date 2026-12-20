import { Component, type ErrorInfo, type ReactNode } from 'react';

import { logger } from '../lib/logger';

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
}

interface State {
  hasError: boolean;
}

/** Catches render errors below it, logs them and shows a fallback instead of a blank page. */
export class ErrorBoundary extends Component<Props, State> {
  override state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  override componentDidCatch(error: Error, info: ErrorInfo) {
    logger.error('render error', { message: error.message, componentStack: info.componentStack });
  }

  override render() {
    if (!this.state.hasError) return this.props.children;
    return this.props.fallback ?? <p role="alert">Something went wrong. Please reload the page.</p>;
  }
}
