import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { SampleHerd } from '@/mock/SampleHerd';

import { startAt } from '../test/start-at';
import { App } from './App';

describe('App', () => {
  it('opens on the home screen, with its tab marked', () => {
    startAt('/');

    render(<App />, { wrapper: SampleHerd });

    expect(screen.getByRole('heading', { name: 'Bom dia, Rosana' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Início' })).toHaveAttribute('aria-current', 'page');
  });

  it('says that an address does not exist, with no tab marked', () => {
    startAt('/nada');

    render(<App />, { wrapper: SampleHerd });

    expect(screen.getByRole('heading', { name: 'Não achamos esta página.' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Início' })).not.toHaveAttribute('aria-current');
  });

  it('offers a way out of an address that does not exist', () => {
    startAt('/nada');
    render(<App />, { wrapper: SampleHerd });

    fireEvent.click(screen.getByRole('link', { name: 'Ver os animais' }));

    expect(screen.getByRole('heading', { name: 'Animais' })).toBeInTheDocument();
  });
});
