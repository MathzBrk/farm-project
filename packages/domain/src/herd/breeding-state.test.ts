import { describe, expect, it } from 'vitest';

import { breedingState, calvingEstimate, femaleKind } from './breeding-state';
import type { AnimalRecords } from './records';
import { aCalving, aLoss, anInsemination, aPregnancy, recordsOf, TODAY } from './records.fixture';

/** Reads the state with every list also reversed: the order of arrival must not matter. */
function stateOf(records: Partial<AnimalRecords>) {
  const cow = recordsOf(records);
  const state = breedingState(cow, TODAY);
  const reversed = breedingState(
    {
      ...cow,
      inseminations: cow.inseminations.toReversed(),
      pregnancies: cow.pregnancies.toReversed(),
      pregnancyLosses: cow.pregnancyLosses.toReversed(),
      calvings: cow.calvings.toReversed(),
    },
    TODAY,
  );
  expect(reversed).toEqual(state);
  return state;
}

const inseminations = [anInsemination()];
const pregnancies = [aPregnancy()];
const again = anInsemination({ id: 'again', occurredOn: '2026-07-01' });

describe('breedingState', () => {
  it('is open without events', () => {
    expect(stateOf({})).toEqual({ type: 'open' });
  });

  it('follows a whole life', () => {
    const second = anInsemination({ id: 'second', occurredOn: '2026-02-01' });
    const confirmed = aPregnancy({ inseminationId: 'second' });
    const third = aPregnancy({ id: 'third', inseminationId: 'again', confirmedOn: '2026-09-01' });
    const calving = aCalving({ inseminationId: 'again', occurredOn: '2026-12-20' });

    const life = { inseminations: [...inseminations, second] };
    expect(stateOf(life)).toEqual({ type: 'inseminated', insemination: second });
    const pregnant = { ...life, pregnancies: [confirmed] };
    expect(stateOf(pregnant)).toMatchObject({ type: 'pregnant', pregnancy: confirmed });
    const lost = { ...pregnant, pregnancyLosses: [aLoss()] };
    expect(stateOf(lost)).toEqual({ type: 'open' });
    const inseminatedAgain = { ...lost, inseminations: [...life.inseminations, again] };
    expect(stateOf(inseminatedAgain)).toEqual({ type: 'inseminated', insemination: again });
    const pregnantAgain = { ...inseminatedAgain, pregnancies: [confirmed, third] };
    expect(stateOf(pregnantAgain)).toMatchObject({ type: 'pregnant', pregnancy: third });
    expect(stateOf({ ...pregnantAgain, calvings: [calving] })).toEqual({ type: 'open' });
  });

  it('estimates the calving of a pregnant cow', () => {
    expect(stateOf({ inseminations, pregnancies })).toEqual({
      type: 'pregnant',
      pregnancy: aPregnancy(),
      expectedCalving: { around: '2026-10-22', group: 'nextDays' },
    });
  });

  it('opens after a calving whose pregnancy was never confirmed', () => {
    expect(stateOf({ inseminations, calvings: [aCalving()] })).toEqual({ type: 'open' });
  });

  it('ignores a pregnancy confirmed after the cow had already calved', () => {
    expect(
      stateOf({
        inseminations,
        calvings: [aCalving({ inseminationId: null, occurredOn: '2026-02-01' })],
        pregnancies,
      }),
    ).toEqual({ type: 'open' });
  });

  it('keeps a pregnancy after an older calving', () => {
    const calvings = [aCalving({ inseminationId: null, occurredOn: '2025-06-01' })];

    expect(stateOf({ inseminations, pregnancies, calvings }).type).toBe('pregnant');
  });

  it('ignores a pregnancy whose insemination is missing', () => {
    expect(stateOf({ pregnancies })).toEqual({ type: 'open' });
  });

  it.each([
    ['one insemination', 'insemination'],
    ['two inseminations', 'copy'],
  ])('opens after one loss of a pregnancy recorded twice, with %s', (_, inseminationId) => {
    const copy = anInsemination({ id: 'copy', registeredAt: '2026-01-10T18:00:00.000Z' });
    const twice = {
      inseminations: [...inseminations, copy],
      pregnancies: [...pregnancies, aPregnancy({ id: 'copy', inseminationId })],
    };

    expect(stateOf(twice).type).toBe('pregnant');
    expect(stateOf({ ...twice, pregnancyLosses: [aLoss()] })).toEqual({ type: 'open' });
  });

  it.each([
    ['the same insemination', 'insemination'],
    ['a copy of the insemination', 'copy'],
  ])('stays open when a copy from %s is confirmed after the loss', (_, inseminationId) => {
    const late = aPregnancy({ id: 'late', inseminationId, confirmedOn: '2026-05-12' });

    expect(
      stateOf({
        inseminations: [...inseminations, anInsemination({ id: 'copy' })],
        pregnancies: [...pregnancies, late],
        pregnancyLosses: [aLoss()],
      }),
    ).toEqual({ type: 'open' });
  });

  it('counts a new pregnancy even when the older loss was dated after its insemination', () => {
    const next = aPregnancy({ id: 'next', inseminationId: 'again', confirmedOn: '2026-09-01' });

    expect(
      stateOf({
        inseminations: [...inseminations, again],
        pregnancies: [...pregnancies, next],
        pregnancyLosses: [aLoss({ occurredOn: '2026-07-10' })],
      }),
    ).toMatchObject({ type: 'pregnant', pregnancy: next });
  });

  it('keeps an insemination made before a loss was recorded', () => {
    expect(
      stateOf({
        inseminations: [...inseminations, again],
        pregnancies,
        pregnancyLosses: [aLoss({ occurredOn: '2026-07-10' })],
      }),
    ).toEqual({ type: 'inseminated', insemination: again });
  });

  it('opens after a loss that a slow clock stamped before its pregnancy on the same day', () => {
    const at = (time: string) => ({ registeredAt: `2026-03-10T${time}:00.000Z` });

    expect(
      stateOf({
        inseminations,
        pregnancies: [aPregnancy(at('12:00'))],
        pregnancyLosses: [aLoss({ occurredOn: '2026-03-10', ...at('11:55') })],
      }),
    ).toEqual({ type: 'open' });
  });

  it('keeps an insemination when the pregnancy of an old loss is missing', () => {
    expect(stateOf({ inseminations, pregnancyLosses: [aLoss()] }).type).toBe('inseminated');
  });

  it('orders events of the same day by when they were recorded, then by step', () => {
    const occurredOn = '2026-01-10';
    const calving = aCalving({ inseminationId: null, occurredOn });
    const later = anInsemination({ registeredAt: '2026-01-10T18:00:00.000Z' });

    expect(stateOf({ inseminations: [later], calvings: [calving] }).type).toBe('inseminated');
    expect(stateOf({ inseminations, calvings: [calving] }).type).toBe('open');
  });
});

describe('calvingEstimate', () => {
  // 285 days after 2026-03-16 is 2026-12-26.
  it.each([
    ['2026-12-27', 'nextDays', 'a day late'],
    ['2026-12-26', 'nextDays', 'today'],
    ['2026-12-19', 'nextDays', '7 days left'],
    ['2026-12-18', 'nextWeeks', '8 days left'],
    ['2026-11-26', 'nextWeeks', '30 days left'],
    ['2026-11-25', 'later', '31 days left'],
  ])('on %s is %s (%s)', (today, group) => {
    expect(calvingEstimate('2026-03-16', today)).toEqual({ around: '2026-12-26', group });
  });
});

it('calls a female a cow once she has calved', () => {
  expect(femaleKind(recordsOf())).toBe('heifer');
  expect(femaleKind(recordsOf({ calvings: [aCalving()] }))).toBe('cow');
});
