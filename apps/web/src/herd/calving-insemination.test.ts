import type { Insemination } from '@family-herd/domain/herd';
import { describe, expect, it } from 'vitest';

import { aCow } from '../../test/a-cow';
import { inseminationOfCalving } from './calving-insemination';

const by = { registeredBy: 'm', registeredAt: '2026-12-01T10:00:00.000Z' };

const insemination = (id: string, occurredOn: string): Insemination => ({
  id,
  cowId: 'animal',
  fatherName: null,
  occurredOn,
  ...by,
});

const calving = (occurredOn: string, inseminationId: string | null = null) => ({
  id: `calving-${occurredOn}`,
  cowId: 'animal',
  inseminationId,
  occurredOn,
  stillbornCount: 0,
  ...by,
});

const pregnancy = (inseminationId: string) => ({
  id: `pregnancy-${inseminationId}`,
  cowId: 'animal',
  inseminationId,
  confirmedOn: '2026-04-01',
  ...by,
});

const lossOfFirst = {
  id: 'loss',
  cowId: 'animal',
  pregnancyId: 'pregnancy-first',
  occurredOn: '2026-05-01',
  ...by,
};

describe('inseminationOfCalving', () => {
  it('is the latest one before the calving', () => {
    const cow = aCow({
      inseminations: [
        insemination('first', '2026-01-01'),
        insemination('second', '2026-02-01'),
        insemination('after', '2026-12-01'),
      ],
    });

    const found = inseminationOfCalving(cow, '2026-11-10');

    expect(found?.id).toBe('second');
  });

  it('is the one a pregnancy confirmed', () => {
    const cow = aCow({
      inseminations: [insemination('first', '2026-01-01'), insemination('second', '2026-02-01')],
      pregnancies: [pregnancy('first')],
    });

    const found = inseminationOfCalving(cow, '2026-11-10');

    expect(found?.id).toBe('first');
  });

  it('is the latest when the cow was inseminated again after the pregnancy was noticed', () => {
    const cow = aCow({
      inseminations: [insemination('first', '2026-01-01'), insemination('second', '2026-05-01')],
      pregnancies: [pregnancy('first')],
    });

    const found = inseminationOfCalving(cow, '2027-02-10');

    expect(found?.id).toBe('second');
  });

  it('is unknown when the cow already calved after it', () => {
    const cow = aCow({
      inseminations: [insemination('first', '2025-01-01')],
      calvings: [calving('2025-10-10')],
    });

    const found = inseminationOfCalving(cow, '2026-11-10');

    expect(found).toBeNull();
  });

  it('is unknown when it led to a later calving', () => {
    const cow = aCow({
      inseminations: [insemination('first', '2025-01-01')],
      calvings: [calving('2025-10-12', 'first')],
    });

    const found = inseminationOfCalving(cow, '2025-10-10');

    expect(found).toBeNull();
  });

  it('is unknown when that pregnancy was lost, even with an earlier insemination', () => {
    const cow = aCow({
      inseminations: [insemination('failed', '2025-12-01'), insemination('first', '2026-01-01')],
      pregnancies: [pregnancy('first')],
      pregnancyLosses: [lossOfFirst],
    });

    const found = inseminationOfCalving(cow, '2026-11-10');

    expect(found).toBeNull();
  });

  it('is found for an old calving from before the pregnancy that was lost', () => {
    const cow = aCow({
      inseminations: [insemination('old', '2024-01-01'), insemination('first', '2026-01-01')],
      pregnancies: [pregnancy('first')],
      pregnancyLosses: [lossOfFirst],
    });

    const found = inseminationOfCalving(cow, '2024-10-10');

    expect(found?.id).toBe('old');
  });
});
