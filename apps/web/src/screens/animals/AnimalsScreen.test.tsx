import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { App } from '@/App';
import { ANIMAL } from '@/mock/sample-ids';
import { SampleHerd } from '@/mock/SampleHerd';

import { startAt } from '../../../test/start-at';

const listed = () => screen.getAllByRole('listitem').map((row) => row.textContent);

describe('AnimalsScreen', () => {
  it('lists the herd by name, without those that left', () => {
    startAt('/animals');

    render(<App />, { wrapper: SampleHerd });

    expect(screen.getByRole('status')).toHaveTextContent('11 animais');
    expect(listed()[0]).toBe('Bonecanº 008 · GirVazia');
    expect(listed().at(-1)).toContain('Princesa');
  });

  it.each([
    ['Machos', '1 animal', 'Fumaça'],
    ['Saíram', '1 animal', 'Malhada'],
    ['Fêmeas', '10 animais', 'Boneca'],
  ])('filters by "%s"', (filter, count, first) => {
    startAt('/animals');
    render(<App />, { wrapper: SampleHerd });

    fireEvent.click(screen.getByRole('button', { name: filter }));

    expect(screen.getByRole('status')).toHaveTextContent(count);
    expect(listed()[0]).toContain(first);
    expect(screen.getByRole('button', { name: filter })).toHaveAttribute('aria-pressed', 'true');
  });

  it.each([
    ['31', 'Estrela'],
    ['fumaca', 'Fumaça'],
  ])('finds "%s"', (text, name) => {
    startAt('/animals');
    render(<App />, { wrapper: SampleHerd });

    fireEvent.change(screen.getByRole('textbox', { name: 'Procurar animal' }), {
      target: { value: text },
    });

    expect(listed()).toHaveLength(1);
    expect(listed()[0]).toContain(name);
  });

  it('keeps the filter and the search in the address', () => {
    startAt('/animals?filter=left&q=mal');

    render(<App />, { wrapper: SampleHerd });

    expect(screen.getByRole('textbox', { name: 'Procurar animal' })).toHaveValue('mal');
    expect(listed()).toHaveLength(1);
  });

  it('says that nothing was found', () => {
    startAt('/animals?q=zebu');

    render(<App />, { wrapper: SampleHerd });

    expect(screen.getByText('Nenhum animal com esse nome ou número.')).toBeInTheDocument();
  });

  it.each([
    ['q=malhada', 'Ver em “Saíram”', 'Malhada'],
    ['filter=females&q=fumaca', 'Ver em “No rebanho”', 'Fumaça'],
  ])('offers the list that has what the filter hides: "%s"', (search, button, name) => {
    startAt(`/animals?${search}`);
    render(<App />, { wrapper: SampleHerd });

    fireEvent.click(screen.getByRole('button', { name: button }));

    expect(listed()).toHaveLength(1);
    expect(listed()[0]).toContain(name);
  });

  it('opens the profile of an animal', () => {
    startAt('/animals');
    render(<App />, { wrapper: SampleHerd });

    fireEvent.click(screen.getByRole('link', { name: /Mimosa/ }));

    expect(window.location.pathname).toBe(`/animals/${ANIMAL.mimosa}`);
    expect(screen.getByRole('heading', { name: 'Mimosa' })).toBeInTheDocument();
  });
});
