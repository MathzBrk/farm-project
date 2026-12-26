import type { LocalDate } from '../local-date';
import { fail, ok, type Result } from '../result';
import type { HerdErrorCode } from './errors';
import { checkBreedingEvent, checkEventDate } from './event-rules';
import {
  aroundCalving,
  aroundInsemination,
  aroundLoss,
  aroundPregnancy,
  checkOrder,
  datesAfterBirth,
  type LinkedDates,
} from './history';
import type {
  Animal,
  AnimalRecords,
  Calving,
  Insemination,
  Pregnancy,
  PregnancyLoss,
  Weaning,
} from './records';

type DatedCowEvent =
  | { readonly recordType: 'insemination'; readonly record: Insemination }
  | { readonly recordType: 'pregnancy'; readonly record: Pregnancy }
  | { readonly recordType: 'pregnancyLoss'; readonly record: PregnancyLoss };

type DatedWeaning = { readonly recordType: 'weaning'; readonly record: Weaning };
type DatedCalving = { readonly recordType: 'calving'; readonly record: Calving };

/** The event to correct, with the records its new date must agree with. */
export type DatedTarget =
  | (DatedCowEvent & { readonly cow: AnimalRecords })
  | (DatedWeaning & { readonly calf: AnimalRecords })
  | (DatedCalving & { readonly cow: AnimalRecords; readonly calves: readonly AnimalRecords[] });

/** The event with its new date. The calves of a calving are born on that date too. */
export type CorrectedEvent =
  DatedCowEvent | DatedWeaning | (DatedCalving & { readonly calves: readonly Animal[] });

export function correctEventDate(
  target: DatedTarget,
  date: LocalDate,
  today: LocalDate,
): Result<CorrectedEvent, HerdErrorCode> {
  const error = checkNewDate(target, date, today);
  return error ? fail(error) : ok(withDate(target, date));
}

function checkNewDate(
  target: DatedTarget,
  date: LocalDate,
  today: LocalDate,
): HerdErrorCode | null {
  if (target.recordType === 'weaning') return checkEventDate(target.calf.animal, date, today);
  return (
    checkBreedingEvent(target.cow.animal, date, today) ?? checkOrder(date, datesAround(target))
  );
}

function datesAround(target: Exclude<DatedTarget, DatedWeaning>): LinkedDates {
  const { cow, record } = target;
  switch (target.recordType) {
    case 'insemination':
      return aroundInsemination(cow, record.id);
    case 'pregnancy':
      return aroundPregnancy(cow, record.id, target.record.inseminationId);
    case 'pregnancyLoss':
      return aroundLoss(cow, target.record.pregnancyId);
    case 'calving':
      return {
        ...aroundCalving(cow, target.record.inseminationId),
        after: target.calves.flatMap(datesAfterBirth),
      };
  }
}

function withDate(target: DatedTarget, date: LocalDate): CorrectedEvent {
  switch (target.recordType) {
    case 'insemination':
      return { recordType: 'insemination', record: { ...target.record, occurredOn: date } };
    case 'pregnancy':
      return { recordType: 'pregnancy', record: { ...target.record, confirmedOn: date } };
    case 'pregnancyLoss':
      return { recordType: 'pregnancyLoss', record: { ...target.record, occurredOn: date } };
    case 'weaning':
      return { recordType: 'weaning', record: { ...target.record, occurredOn: date } };
    case 'calving':
      return {
        recordType: 'calving',
        record: { ...target.record, occurredOn: date },
        calves: target.calves.map(({ animal }) => ({ ...animal, bornOn: date })),
      };
  }
}
