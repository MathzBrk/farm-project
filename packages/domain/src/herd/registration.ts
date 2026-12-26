import type { Recording, Registration } from './records';

/** The part of a recording that stays on the record. */
export function registrationOf({ registeredBy, registeredAt }: Recording): Registration {
  return { registeredBy, registeredAt };
}
