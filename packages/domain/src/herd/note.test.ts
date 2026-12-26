import { describe, expect, it } from 'vitest';

import { registerNote, updateNote } from './note';
import { aNote, aRecording, TODAY } from './records.fixture';

describe('registerNote', () => {
  const newNote = { noteId: 'new', animalId: 'mimosa', body: ' Vacinada\n', notedOn: '2026-12-26' };

  it('returns the note', () => {
    expect(registerNote(newNote, aRecording)).toEqual({
      ok: true,
      value: {
        id: 'new',
        animalId: 'mimosa',
        body: 'Vacinada',
        notedOn: '2026-12-26',
        registeredBy: 'joao',
        registeredAt: '2026-12-26T09:00:00.000Z',
      },
    });
  });

  it('refuses a date in the future', () => {
    expect(registerNote({ ...newNote, notedOn: '2026-12-27' }, aRecording)).toEqual({
      ok: false,
      error: 'DATE_IN_FUTURE',
    });
  });
});

describe('updateNote', () => {
  it('changes the text and the date, and keeps the author', () => {
    expect(updateNote(aNote(), { body: ' Vermifugada ', notedOn: '2026-02-01' }, TODAY)).toEqual({
      ok: true,
      value: aNote({ body: 'Vermifugada', notedOn: '2026-02-01' }),
    });
  });

  it('refuses a date in the future', () => {
    expect(updateNote(aNote(), { body: 'Vacinada', notedOn: '2026-12-27' }, TODAY)).toEqual({
      ok: false,
      error: 'DATE_IN_FUTURE',
    });
  });
});
