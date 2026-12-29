import { describe, expect, it } from 'vitest';

import { sampleHerd } from '@/mock/sample-herd';
import { ANIMAL, MEMBER } from '@/mock/sample-ids';

import { NO_PHOTOS } from '../../test/a-herd';
import { animalViews } from './animal-view';
import { allNotes, searchNotes } from './note-search';

const TODAY = '2026-12-14';
const NOTES = allNotes(animalViews(sampleHerd(TODAY), NO_PHOTOS, TODAY));
const NO_FILTER = { animalId: '', period: '', memberId: '' };

describe('searchNotes', () => {
  it('ignores accents and case', () => {
    const found = searchNotes(NOTES, 'REMEDIO', NO_FILTER, TODAY);

    expect(found.map(({ note }) => note.notedOn)).toEqual(['2026-12-11', '2026-11-28']);
  });

  it('needs every word, in the text or in the name of the animal', () => {
    const found = searchNotes(NOTES, 'estrela remedio', NO_FILTER, TODAY);

    expect(found.map(({ note }) => note.notedOn)).toEqual(['2026-12-11']);
  });

  it('ignores the punctuation of a dictated search', () => {
    const found = searchNotes(NOTES, 'Remédio, pomada.', NO_FILTER, TODAY);

    expect(found.map(({ note }) => note.notedOn)).toEqual(['2026-12-11']);
  });

  it('leaves the same weekday of last week out of the week', () => {
    const found = searchNotes(NOTES, '', { ...NO_FILTER, period: 'week' }, '2026-12-18');

    expect(found.map(({ note }) => note.notedOn)).toEqual(['2026-12-13']);
  });

  it.each([
    ['week', ['2026-12-13', '2026-12-11']],
    ['month', ['2026-12-13', '2026-12-11', '2026-12-05']],
    [
      'quarter',
      ['2026-12-13', '2026-12-11', '2026-12-05', '2026-11-28', '2026-11-20', '2026-10-20'],
    ],
  ])('filters by the period "%s"', (period, days) => {
    const found = searchNotes(NOTES, '', { ...NO_FILTER, period }, TODAY);

    expect(found.map(({ note }) => note.notedOn)).toEqual(days);
  });

  it('joins the filters', () => {
    const filter = { animalId: ANIMAL.estrela, period: 'month', memberId: MEMBER.rosana };

    const found = searchNotes(NOTES, '', filter, TODAY);

    expect(found.map(({ note }) => note.notedOn)).toEqual(['2026-12-11']);
  });
});
