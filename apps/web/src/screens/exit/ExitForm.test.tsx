import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { App } from '@/App';
import { Toaster } from '@/components/ui/sonner';
import { animalViews } from '@/herd/animal-view';
import { HerdContext } from '@/herd/herd-context';
import type { HerdOperation } from '@/herd/operations';
import { sampleHerd } from '@/mock/sample-herd';
import { ANIMAL } from '@/mock/sample-ids';
import { SampleHerd } from '@/mock/SampleHerd';

import { aHerd, NO_PHOTOS } from '../../../test/a-herd';
import { anAnimal } from '../../../test/an-animal';
import { startAt } from '../../../test/start-at';
import { UndoExitButton } from './UndoExitButton';

describe('ExitForm', () => {
  it('asks first what happened', () => {
    startAt(`/animals/${ANIMAL.boneca}`);
    render(<App />, { wrapper: SampleHerd });

    fireEvent.click(screen.getByRole('link', { name: 'Vendeu ou morreu' }));

    expect(screen.getByRole('button', { name: 'Escolha vendeu ou morreu' })).toBeDisabled();
    expect(screen.queryByRole('group', { name: 'Quando?' })).not.toBeInTheDocument();
  });

  it('records a sale with its price and buyer', async () => {
    startAt(`/animals/${ANIMAL.boneca}/exit`);
    render(<App />, { wrapper: SampleHerd });
    fireEvent.click(screen.getByRole('radio', { name: 'Vendeu' }));
    fireEvent.change(screen.getByLabelText('Por quanto?'), { target: { value: '4.800,50' } });
    fireEvent.change(screen.getByLabelText('Para quem?'), { target: { value: 'o vizinho' } });

    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    expect(await screen.findByText('Vendida em 14/12/2026')).toBeInTheDocument();
    expect(screen.getByText('R$ 4.800,50, para o vizinho')).toBeInTheDocument();
    expect(await screen.findByText('Anotado: Boneca foi vendida')).toBeInTheDocument();
  });

  it('records a death without a cause', async () => {
    startAt(`/animals/${ANIMAL.fumaca}/exit`);
    render(<App />, { wrapper: SampleHerd });
    fireEvent.click(screen.getByRole('radio', { name: 'Morreu' }));

    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    expect(await screen.findByText('Morreu em 14/12/2026')).toBeInTheDocument();
    expect(await screen.findByText('Anotado: Fumaça morreu')).toBeInTheDocument();
  });

  it('does not take a price that is not a number', () => {
    startAt(`/animals/${ANIMAL.boneca}/exit`);
    render(<App />, { wrapper: SampleHerd });
    fireEvent.click(screen.getByRole('radio', { name: 'Vendeu' }));

    fireEvent.change(screen.getByLabelText('Por quanto?'), { target: { value: 'cinco mil' } });

    expect(screen.getByRole('button', { name: 'Escreva o preço só com números' })).toBeDisabled();
  });
});

describe('UndoExitButton', () => {
  it('brings the animal back', async () => {
    startAt(`/animals/${ANIMAL.malhada}`);
    render(<App />, { wrapper: SampleHerd });

    fireEvent.click(screen.getByRole('button', { name: 'Foi engano? Desfazer' }));

    expect(screen.getByText('Vazia')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Saiu da fazenda' })).not.toBeInTheDocument();
    expect(await screen.findByText('Pronto, voltou para o rebanho')).toBeInTheDocument();
  });

  it('says which exit it undoes', () => {
    const [malhada] = animalViews(sampleHerd('2026-12-14'), NO_PHOTOS, '2026-12-14').filter(
      ({ id }) => id === ANIMAL.malhada,
    );
    if (!malhada) throw new Error('Malhada is in the sample');
    const recorded: HerdOperation[] = [];
    const herd = aHerd({
      record: (operations) => {
        recorded.push(...operations);
        return Promise.resolve(null);
      },
    });
    render(
      <HerdContext value={herd}>
        <UndoExitButton animal={malhada} />
      </HerdContext>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Foi engano? Desfazer' }));

    const exitRegisteredAt = malhada.records.animal.exit?.registeredAt;
    expect(exitRegisteredAt).toBeDefined();
    expect(recorded).toEqual([
      { type: 'undoExit', data: { animalId: ANIMAL.malhada, exitRegisteredAt } },
    ]);
  });

  it('says that it came back without a tag that is now on another animal', async () => {
    const tag = { earTag: '27' };
    const exit = {
      reason: 'died',
      deathCause: null,
      leftOn: '2026-12-01',
      registeredBy: 'rosana',
      registeredAt: '2026-12-01T10:00:00.000Z',
    } as const;
    const herd = {
      ...sampleHerd('2026-12-14'),
      animals: [anAnimal({ ...tag, exit }), anAnimal({ id: 'other', earTag: '027' })],
    };
    const [animal, ...others] = animalViews(herd, NO_PHOTOS, '2026-12-14');
    if (!animal) throw new Error('the herd has two animals');
    render(
      <HerdContext value={aHerd({ animals: [animal, ...others] })}>
        <UndoExitButton animal={animal} />
        <Toaster />
      </HerdContext>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Foi engano? Desfazer' }));

    expect(
      await screen.findByText(/mas sem o brinco: o nº 27 já está em outro animal/),
    ).toBeVisible();
  });
});
