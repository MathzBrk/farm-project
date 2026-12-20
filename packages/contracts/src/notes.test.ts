import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { CreateNoteInputSchema, ListNotesQuerySchema, NoteParamsSchema } from './notes.ts';

describe('CreateNoteInputSchema', () => {
  it('trims the title and accepts missing or null content', () => {
    assert.deepEqual(CreateNoteInputSchema.parse({ title: '  Hello  ' }), { title: 'Hello' });
    assert.deepEqual(CreateNoteInputSchema.parse({ title: 'Hi', content: null }), {
      title: 'Hi',
      content: null,
    });
  });

  it('rejects an empty, blank or too long title', () => {
    for (const title of ['', '   ', 'x'.repeat(121)]) {
      assert.equal(
        CreateNoteInputSchema.safeParse({ title }).success,
        false,
        JSON.stringify(title),
      );
    }
  });

  it('rejects content longer than 5000 characters', () => {
    const result = CreateNoteInputSchema.safeParse({ title: 'ok', content: 'x'.repeat(5001) });

    assert.equal(result.success, false);
  });

  it('rejects a missing body', () => {
    assert.equal(CreateNoteInputSchema.safeParse(undefined).success, false);
  });
});

describe('ListNotesQuerySchema', () => {
  it('defaults limit to 20 and coerces query-string values between 1 and 100', () => {
    assert.deepEqual(ListNotesQuerySchema.parse({}), { limit: 20 });
    assert.deepEqual(ListNotesQuerySchema.parse({ limit: '100' }), { limit: 100 });
  });

  it('rejects out-of-range, fractional and non-numeric limits', () => {
    for (const limit of ['0', '101', '1.5', 'abc', '']) {
      assert.equal(ListNotesQuerySchema.safeParse({ limit }).success, false, JSON.stringify(limit));
    }
  });
});

describe('NoteParamsSchema', () => {
  it('accepts a UUID and rejects anything else', () => {
    const id = '0199a0c4-5b1e-7c3a-9f2d-1a2b3c4d5e6f';

    assert.deepEqual(NoteParamsSchema.parse({ id }), { id });
    assert.equal(NoteParamsSchema.safeParse({ id: 'not-a-uuid' }).success, false);
  });
});
