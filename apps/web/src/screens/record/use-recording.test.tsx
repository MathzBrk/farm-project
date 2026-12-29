import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router';
import { describe, expect, it } from 'vitest';

import { Toaster } from '@/components/ui/sonner';
import { animalViews } from '@/herd/animal-view';
import { type Herd, HerdContext, type RecordProblem } from '@/herd/herd-context';
import { sampleHerd } from '@/mock/sample-herd';
import { CalvingForm } from '@/screens/calving/CalvingForm';
import { NoteForm } from '@/screens/note/NoteForm';

import { aHerd, NO_PHOTOS } from '../../../test/a-herd';

const [animal] = animalViews(sampleHerd('2026-12-14'), NO_PHOTOS, '2026-12-14');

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

/** The form of a calving, with the screens it can leave to. */
function calvingFormOn(herd: Herd) {
  return (
    <HerdContext value={herd}>
      <MemoryRouter initialEntries={['/calving']}>
        <Routes>
          <Route element={<Outlet context={animal} />}>
            <Route path="calving" element={<CalvingForm />} />
          </Route>
          <Route path="animals/:animalId" element={<p>O perfil</p>} />
          <Route path="*" element={<p>O parto anotado</p>} />
        </Routes>
        <Toaster />
      </MemoryRouter>
    </HerdContext>
  );
}

/** A phone that only finishes saving when the test says so. */
function aPendingSave() {
  let resolve: (problem: RecordProblem | null) => void = () => undefined;
  const saved = new Promise<RecordProblem | null>((done) => {
    resolve = done;
  });
  return {
    record: () => saved,
    finish: async () => {
      resolve(null);
      await saved;
    },
  };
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

  it('waits on the form until the phone writes it', () => {
    render(noteFormOn(aHerd({ record: () => new Promise(() => undefined) })));
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Mancando' } });

    fireEvent.click(screen.getByRole('button', { name: 'Guardar anotação' }));

    expect(screen.getByRole('textbox')).toBeInTheDocument();
    expect(screen.queryByText('Anotação guardada')).not.toBeInTheDocument();
  });

  it('says that it was saved after the phone wrote it', async () => {
    const saving = aPendingSave();
    render(noteFormOn(aHerd({ record: saving.record })));
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Mancando' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar anotação' }));

    void saving.finish();

    expect(await screen.findByText('Anotação guardada')).toBeInTheDocument();
    expect(await screen.findByText('O perfil')).toBeInTheDocument();
  });

  it('stays where the person went when the phone finishes later', async () => {
    const saving = aPendingSave();
    render(calvingFormOn(aHerd({ record: saving.record })));
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Macho' }));
    fireEvent.click(screen.getByRole('button', { name: /Salvar parto|Continuar/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));

    await act(saving.finish);

    expect(screen.getByText('O perfil')).toBeInTheDocument();
    expect(await screen.findByText('Parto anotado')).toBeInTheDocument();
  });

  it('lets the next screen say that a calving was saved', async () => {
    render(calvingFormOn(aHerd()));
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Macho' }));

    fireEvent.click(screen.getByRole('button', { name: 'Salvar parto' }));

    expect(await screen.findByText('O parto anotado')).toBeInTheDocument();
    expect(screen.queryByText('Parto anotado')).not.toBeInTheDocument();
  });

  it('locks the answers of a note while it saves', () => {
    render(noteFormOn(aHerd({ record: () => new Promise(() => undefined) })));
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Mancando' } });

    fireEvent.click(screen.getByRole('button', { name: 'Guardar anotação' }));

    expect(screen.getByRole('textbox')).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeEnabled();
  });

  it('locks the answers and the way back of a calving while it saves', () => {
    render(calvingFormOn(aHerd({ record: () => new Promise(() => undefined) })));
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Macho' }));

    fireEvent.click(screen.getByRole('button', { name: 'Salvar parto' }));

    expect(screen.getByRole('radio', { name: 'Macho' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Voltar' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeEnabled();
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
