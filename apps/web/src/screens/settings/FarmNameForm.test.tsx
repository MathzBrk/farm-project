import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';

import { App } from '@/App';
import { HerdContext } from '@/herd/herd-context';
import type { HerdOperation } from '@/herd/operations';
import { SampleHerd } from '@/mock/SampleHerd';

import { aHerd } from '../../../test/a-herd';
import { startAt } from '../../../test/start-at';

describe('FarmNameForm', () => {
  it('starts with the name of today, and waits for another', () => {
    startAt('/settings/farm-name');

    render(<App />, { wrapper: SampleHerd });

    expect(screen.getByRole('heading', { name: 'Nome da fazenda' })).toBeInTheDocument();
    expect(screen.getByLabelText('Qual é o nome?')).toHaveValue('Fazenda Boa Vista');
    expect(screen.getByRole('button', { name: 'Escreva o nome novo' })).toBeDisabled();
  });

  it.each(['', '   ', ' Fazenda Boa Vista '])('does not take "%s"', (value) => {
    startAt('/settings/farm-name');
    render(<App />, { wrapper: SampleHerd });

    fireEvent.change(screen.getByLabelText('Qual é o nome?'), { target: { value } });

    expect(screen.getByRole('button', { name: 'Escreva o nome novo' })).toBeDisabled();
  });

  it('goes back to "Ajustes" after saving, with the new name', async () => {
    startAt('/settings');
    render(<App />, { wrapper: SampleHerd });
    fireEvent.click(screen.getByRole('link', { name: 'Trocar nome da fazenda' }));
    fireEvent.change(screen.getByLabelText('Qual é o nome?'), { target: { value: 'Sítio Novo' } });

    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    expect(await screen.findByText('Salvo: nome da fazenda')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Sítio Novo' })).toBeInTheDocument();
    expect(screen.queryByText('Fazenda Boa Vista')).not.toBeInTheDocument();
  });

  it('records the name without the spaces around it', async () => {
    const recorded: HerdOperation[] = [];
    const herd = aHerd({
      record: (operations) => {
        recorded.push(...operations);
        return Promise.resolve(null);
      },
    });
    const wrapper = ({ children }: { readonly children: ReactNode }) => (
      <HerdContext value={herd}>{children}</HerdContext>
    );
    startAt('/settings/farm-name');
    render(<App />, { wrapper });
    fireEvent.change(screen.getByLabelText('Qual é o nome?'), {
      target: { value: '  Sítio Novo ' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    expect(await screen.findByText('Salvo: nome da fazenda')).toBeInTheDocument();
    expect(recorded).toEqual([{ type: 'renameFarm', data: { name: 'Sítio Novo' } }]);
  });
});
