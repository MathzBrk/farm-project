import { describe, expect, it } from 'vitest';

import {
  photoUploadRequestSchema,
  photoUrlsRequestSchema,
  searchNotesQuerySchema,
} from '../src/herd/index';

const PHOTO = '01980000-0000-7000-8000-000000000001';

describe('photoUploadRequestSchema', () => {
  it.each(['image/jpeg', 'image/png', 'image/webp'])('accepts %s', (contentType) => {
    const result = photoUploadRequestSchema.safeParse({ contentType });

    expect(result.success).toBe(true);
  });

  it('refuses any other type', () => {
    const result = photoUploadRequestSchema.safeParse({ contentType: 'image/svg+xml' });

    expect(result.success).toBe(false);
  });
});

describe('photoUrlsRequestSchema', () => {
  it.each([0, 201])('refuses %i photos', (count) => {
    const result = photoUrlsRequestSchema.safeParse({
      photoIds: Array.from({ length: count }, () => PHOTO),
    });

    expect(result.success).toBe(false);
  });
});

describe('searchNotesQuerySchema', () => {
  it('trims the words and accepts no filter', () => {
    const query = searchNotesQuerySchema.parse({ text: ' vacina ' });

    expect(query).toEqual({ text: 'vacina' });
  });

  it.each([
    ['blank words', { text: '  ' }],
    ['a NUL character', { text: 'a\0b' }],
    ['a date that does not exist', { text: 'vacina', from: '2026-02-30' }],
  ])('refuses %s', (_case, query) => {
    const result = searchNotesQuerySchema.safeParse(query);

    expect(result.success).toBe(false);
  });
});
