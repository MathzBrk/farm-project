import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { openApp } from '../test/render-app';

describe('App', () => {
  it('opens on the home screen, with its tab marked', () => {
    openApp('/');

    expect(screen.getByRole('heading', { name: 'Roça' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Início' })).toHaveAttribute('aria-current', 'page');
  });

  it('offers a way out of an address that does not exist', () => {
    openApp('/nada');

    expect(screen.getByRole('heading', { name: 'Não achamos esta página.' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Início' })).not.toHaveAttribute('aria-current');

    fireEvent.click(screen.getByRole('link', { name: 'Voltar ao início' }));

    expect(screen.getByRole('heading', { name: 'Roça' })).toBeInTheDocument();
  });
});
