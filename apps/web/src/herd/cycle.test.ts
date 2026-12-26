import { breedingState } from '@family-herd/domain/herd';
import { describe, expect, it } from 'vitest';

import { aCow } from '../../test/a-cow';
import { cycleSteps, inseminationResults } from './cycle';

const TODAY = '2026-12-14';
const by = { registeredBy: 'junior', registeredAt: '2026-01-01T12:00:00.000Z' };
const insemination = (id: string, occurredOn: string) => ({
  id,
  cowId: 'animal',
  fatherName: 'Jaguar',
  occurredOn,
  ...by,
});
const pregnancyOf = (inseminationId: string, confirmedOn: string) => ({
  id: `p-${inseminationId}`,
  cowId: 'animal',
  inseminationId,
  confirmedOn,
  ...by,
});

describe('inseminationResults', () => {
  it('is waiting only for the current one', () => {
    const cow = aCow({
      inseminations: [insemination('first', '2026-11-01'), insemination('second', '2026-12-01')],
    });

    const views = inseminationResults(cow, breedingState(cow, TODAY));

    expect(views.map(({ position, result }) => [position, result])).toEqual([
      [2, 'waiting'],
      [1, 'didNotTake'],
    ]);
  });

  it('took when there was a pregnancy, even one that was lost', () => {
    const cow = aCow({
      inseminations: [insemination('lost', '2026-03-01')],
      pregnancies: [pregnancyOf('lost', '2026-04-10')],
      pregnancyLosses: [
        { id: 'l', cowId: 'animal', pregnancyId: 'p-lost', occurredOn: '2026-05-01', ...by },
      ],
    });

    const views = inseminationResults(cow, breedingState(cow, TODAY));

    expect(views.map(({ result }) => result)).toEqual(['took']);
  });

  it('took when a calving came from it without a pregnancy recorded', () => {
    const cow = aCow({
      inseminations: [insemination('early', '2025-01-01'), insemination('late', '2025-02-01')],
      calvings: [
        {
          id: 'c',
          cowId: 'animal',
          inseminationId: 'late',
          occurredOn: '2025-11-10',
          stillbornCount: 0,
          ...by,
        },
      ],
    });

    const views = inseminationResults(cow, breedingState(cow, TODAY));

    expect(views.map(({ result }) => result)).toEqual(['took', 'didNotTake']);
  });
});

describe('cycleSteps', () => {
  it('has nothing done for an open cow', () => {
    const cow = aCow();

    const steps = cycleSteps(cow, breedingState(cow, TODAY), TODAY);

    expect(steps.map(({ isDone, details }) => [isDone, details])).toEqual([
      [false, 'ainda não'],
      [false, ''],
      [false, ''],
    ]);
  });

  it('waits for the confirmation after an insemination', () => {
    const cow = aCow({ inseminations: [insemination('i', '2026-12-01')] });

    const steps = cycleSteps(cow, breedingState(cow, TODAY), TODAY);

    expect(steps.map(({ isDone, details }) => [isDone, details])).toEqual([
      [true, 'em 01/12/2026'],
      [false, 'esperando confirmar'],
      [false, ''],
    ]);
  });

  it('counts only the inseminations of this pregnancy, and estimates the calving', () => {
    const cow = aCow({
      inseminations: [
        insemination('old', '2025-01-01'),
        insemination('first', '2026-01-15'),
        insemination('second', '2026-03-05'),
      ],
      pregnancies: [pregnancyOf('second', '2026-04-10')],
      calvings: [
        {
          id: 'c',
          cowId: 'animal',
          inseminationId: 'old',
          occurredOn: '2025-10-12',
          stillbornCount: 0,
          ...by,
        },
      ],
    });

    const steps = cycleSteps(cow, breedingState(cow, TODAY), TODAY);

    expect(steps.map(({ isDone, details }) => [isDone, details])).toEqual([
      [true, '2 vezes, última 05/03'],
      [true, 'desde 10/04'],
      [false, 'por volta de 15 de dez.'],
    ]);
  });
});
