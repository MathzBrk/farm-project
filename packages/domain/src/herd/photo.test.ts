import { describe, expect, it } from 'vitest';

import { coverPhoto, registerPhoto, setCoverPhoto } from './photo';
import { anAnimal, aPhoto, aRecording, recordsOf } from './records.fixture';

const newPhoto = { photoId: 'new', animalId: 'mimosa', takenOn: '2026-12-26' };

describe('registerPhoto', () => {
  it('returns a photo that is not uploaded yet', () => {
    expect(registerPhoto(newPhoto, aRecording)).toEqual({
      ok: true,
      value: {
        id: 'new',
        animalId: 'mimosa',
        takenOn: '2026-12-26',
        uploadedAt: null,
        registeredBy: 'joao',
        registeredAt: '2026-12-26T09:00:00.000Z',
      },
    });
  });

  it('refuses a photo from the future', () => {
    expect(registerPhoto({ ...newPhoto, takenOn: '2026-12-27' }, aRecording)).toEqual({
      ok: false,
      error: 'DATE_IN_FUTURE',
    });
  });
});

describe('setCoverPhoto', () => {
  const records = recordsOf({ photos: [aPhoto()] });

  it('chooses a photo of the animal, or goes back to the latest', () => {
    expect(setCoverPhoto(records, 'photo')).toEqual({
      ok: true,
      value: anAnimal({ coverPhotoId: 'photo' }),
    });
    expect(setCoverPhoto(records, null)).toEqual({ ok: true, value: anAnimal() });
  });

  it('refuses a photo the animal does not have', () => {
    expect(setCoverPhoto(records, 'other')).toEqual({ ok: false, error: 'RECORD_NOT_FOUND' });
  });
});

describe('coverPhoto', () => {
  const photos = [
    aPhoto({ id: 'old', takenOn: '2025-01-01' }),
    aPhoto({ id: 'latest', takenOn: '2026-06-01', registeredAt: '2026-06-01T15:00:00.000Z' }),
    aPhoto({ id: 'sameDay', takenOn: '2026-06-01', registeredAt: '2026-06-01T08:00:00.000Z' }),
  ];

  it.each<[string | null, string, string]>([
    ['old', 'old', 'the chosen one'],
    [null, 'latest', 'none chosen'],
    ['deleted', 'latest', 'the chosen one was deleted'],
  ])('with cover %s shows %s (%s)', (coverPhotoId, expected) => {
    expect(coverPhoto(recordsOf({ animal: anAnimal({ coverPhotoId }), photos }))?.id).toBe(
      expected,
    );
  });

  it('is empty without photos', () => {
    expect(coverPhoto(recordsOf())).toBeNull();
  });
});
