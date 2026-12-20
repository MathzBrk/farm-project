import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { App } from './App';

describe('App', () => {
  it('renders the app name and a short description in Portuguese', () => {
    render(<App />);

    expect(screen.getByRole('heading', { name: 'Family Herd' })).toBeInTheDocument();
    expect(screen.getByText('Controle do rebanho da família.')).toBeInTheDocument();
  });
});
