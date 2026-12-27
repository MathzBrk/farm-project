import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router';
import { describe, expect, it } from 'vitest';

import { Toaster } from '@/components/ui/sonner';
import { animalViews } from '@/herd/animal-view';
import { type Herd, HerdContext, type RecordProblem } from '@/herd/herd-context';
import { sampleHerd } from '@/mock/sample-herd';
import { NoteForm } from '@/screens/note/NoteForm';

import { aHerd } from '../../../test/a-herd';

const [animal] = animalViews(sampleHerd('2026-12-14'), new Map(), '2026-12-14');

/** The form of a note, on a phone that answers the way the test wants. */
function noteFormOn(herd: Herd) {
  return (
    <HerdContext value={herd}>
      <MemoryRouter initialEntries={['/note']}>
        <Routes>
          <Route element={<Outlet context={animal} />}>
            <Route path="note" element={<NoteForm />} />
          </Route>
          <Route path="*" element={<p>O perfil</p>} />
        </Routes>
        <Toaster />
      </MemoryRouter>
    </HerdContext>
  );
}

describe('useRecording', () => {
  it('stays on the form with the answers when the phone cannot save', async () => {
    render(noteFormOn(aHerd({ record: () => Promise.resolve('NOT_SAVED') })));
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Mancando' } });

    fireEvent.click(screen.getByRole('button', { name: 'Guardar anotação' }));

    expect(
      await screen.findByText('Não deu para salvar neste celular. Tente de novo.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('textbox')).toHaveValue('Mancando');
    expect(screen.getByRole('button', { name: 'Guardar anotação' })).toBeEnabled();
  });

  it('says that it was saved only after the phone wrote it', async () => {
    let finish: (problem: RecordProblem | null) => void = () => undefined;
    const record = () =>
      new Promise<RecordProblem | null>((resolve) => {
        finish = resolve;
      });
    render(noteFormOn(aHerd({ record })));
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Mancando' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar anotação' }));
    expect(screen.getByRole('textbox')).toBeInTheDocument();

    finish(null);

    expect(await screen.findByText('O perfil')).toBeInTheDocument();
  });

  it('records once when "Salvar" is tapped again while it saves', () => {
    const recorded: unknown[] = [];
    const record: Herd['record'] = (operations) => {
      recorded.push(operations);
      return new Promise(() => undefined);
    };
    render(noteFormOn(aHerd({ record })));
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Mancando' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar anotação' }));

    fireEvent.click(screen.getByRole('button', { name: 'Guardar anotação' }));

    expect(recorded).toHaveLength(1);
  });
});
