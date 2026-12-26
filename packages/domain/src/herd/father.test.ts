import { describe, expect, it } from 'vitest';

import { fatherOf, suggestFatherNames } from './father';
import { anAnimal, anInsemination } from './records.fixture';

describe('fatherOf', () => {
  const calf = anAnimal({ fatherName: 'Sultão' });

  it('comes from the insemination, then from the animal', () => {
    expect(fatherOf(calf, anInsemination({ fatherName: 'Trovão' }))).toBe('Trovão');
    expect(fatherOf(calf, anInsemination())).toBe('Sultão');
    expect(fatherOf(calf, null)).toBe('Sultão');
  });

  it('may be unknown', () => {
    expect(fatherOf(anAnimal(), null)).toBeNull();
  });
});

it('suggests each name once, the latest first, as it was last written', () => {
  const inseminations = [
    anInsemination({ fatherName: 'trovao', registeredAt: '2026-01-01T12:00:00.000Z' }),
    anInsemination({ fatherName: 'Trovão', registeredAt: '2026-03-01T12:00:00.000Z' }),
    anInsemination({ registeredAt: '2026-05-01T12:00:00.000Z' }),
  ];
  const animals = [
    anAnimal({ fatherName: 'Sultão', registeredAt: '2026-04-01T12:00:00.000Z' }),
    anAnimal({ fatherName: 'Barão', registeredAt: '2025-04-01T12:00:00.000Z' }),
  ];

  expect(suggestFatherNames(inseminations, animals)).toEqual(['Sultão', 'Trovão', 'Barão']);
});
