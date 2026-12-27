import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';

import { App } from '@/App';
import { HerdContext, useHerd } from '@/herd/herd-context';
import { ANIMAL } from '@/mock/sample-ids';
import { SampleHerd } from '@/mock/SampleHerd';

import { startAt } from '../../test/start-at';

/** The sample herd on an app that takes no photos. */
const WithoutPhotos = ({ children }: { readonly children: ReactNode }) => (
  <SampleHerd>
    <NoPhotos>{children}</NoPhotos>
  </SampleHerd>
);

function NoPhotos({ children }: { readonly children: ReactNode }) {
  const herd = useHerd();
  return <HerdContext value={{ ...herd, takesPhotos: false }}>{children}</HerdContext>;
}

describe('the app without photos', () => {
  it('starts a new animal at its name, the first of three steps', () => {
    startAt('/animals/new');

    render(<App />, { wrapper: WithoutPhotos });

    expect(screen.getByRole('heading', { name: 'Nome e número' })).toBeInTheDocument();
    expect(screen.getByText('Passo 1 de 3')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Voltar' })).not.toBeInTheDocument();
  });

  it('registers a new animal', async () => {
    startAt('/animals/new');
    render(<App />, { wrapper: WithoutPhotos });
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Macho' }));
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    fireEvent.click(screen.getByRole('radio', { name: /Já estava aqui/ }));

    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    expect(await screen.findByRole('heading', { name: 'Macho sem nome' })).toBeInTheDocument();
  });

  it('asks no photo of the calf', () => {
    startAt(`/animals/${ANIMAL.estrela}/calving`);
    render(<App />, { wrapper: WithoutPhotos });

    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));

    expect(screen.getByRole('radio', { name: 'Macho' })).toBeInTheDocument();
    expect(screen.queryByLabelText('Tirar foto')).not.toBeInTheDocument();
  });

  it.each([
    ['an insemination', ANIMAL.boneca, 'insemination'],
    ['a pregnancy', ANIMAL.estrela31, 'pregnancy'],
  ])('asks no photo with %s', (_event, animalId, form) => {
    startAt(`/animals/${animalId}/record/${form}`);

    render(<App />, { wrapper: WithoutPhotos });

    expect(screen.getByRole('button', { name: 'Salvar' })).toBeInTheDocument();
    expect(screen.queryByLabelText('Tirar foto')).not.toBeInTheDocument();
  });

  it('records a calving', async () => {
    startAt(`/animals/${ANIMAL.estrela}/calving`);
    render(<App />, { wrapper: WithoutPhotos });
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Macho' }));

    fireEvent.click(screen.getByRole('button', { name: 'Salvar parto' }));

    expect(await screen.findByRole('heading', { name: 'Nasceu um bezerro!' })).toBeInTheDocument();
  });

  it.each([
    ['an insemination', ANIMAL.boneca, 'insemination', 'Salvo: inseminação'],
    ['a pregnancy', ANIMAL.estrela31, 'pregnancy', 'Salvo: ficou prenhe'],
  ])('records %s', async (_event, animalId, form, message) => {
    startAt(`/animals/${animalId}/record/${form}`);
    render(<App />, { wrapper: WithoutPhotos });

    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    expect(await screen.findByText(message)).toBeInTheDocument();
  });

  it('goes to the profile, which offers no photo, from the address of the photo form', () => {
    startAt(`/animals/${ANIMAL.boneca}/record/photo`);

    render(<App />, { wrapper: WithoutPhotos });

    expect(screen.getByRole('heading', { name: 'Boneca' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Foto' })).not.toBeInTheDocument();
  });
});
