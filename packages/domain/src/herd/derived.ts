import type { LocalDate } from '../local-date';
import type { Insemination, Pregnancy } from './records';

// Answers worked out from the records. They are never stored.

/** Always an estimate: show it as "around" a date, never as an exact day. */
export type CalvingEstimate = {
  readonly around: LocalDate;
  readonly group: 'nextDays' | 'nextWeeks' | 'later';
};

export type BreedingState =
  | { readonly type: 'open' }
  | { readonly type: 'inseminated'; readonly insemination: Insemination }
  | {
      readonly type: 'pregnant';
      readonly pregnancy: Pregnancy;
      readonly expectedCalving: CalvingEstimate;
    };

/** What an animal's profile may offer right now. */
export type Action =
  | 'registerInsemination'
  /** "Already pregnant": records the insemination and the pregnancy together. */
  | 'registerExistingPregnancy'
  | 'registerPregnancy'
  | 'registerPregnancyLoss'
  | 'registerCalving'
  | 'registerWeaning'
  | 'registerExit'
  | 'undoExit';
