/** Why a record cannot be true. The app explains each one in plain pt-BR. */
export type HerdErrorCode =
  /** A referenced record does not exist on this farm or was undone. */
  | 'RECORD_NOT_FOUND'
  | 'NOT_FEMALE'
  /** The linked insemination, pregnancy or calving belongs to another cow. */
  | 'DIFFERENT_COW'
  /** The mother is the animal itself or one of its own calves. */
  | 'OWN_MOTHER'
  | 'DATE_IN_FUTURE'
  /** The date contradicts a birth or a linked record. */
  | 'DATE_OUT_OF_ORDER'
  | 'AFTER_EXIT'
  /** A second exit, weaning, or loss of the same pregnancy. */
  | 'ALREADY_RECORDED'
  | 'HAS_LINKED_RECORDS'
  /** The birth date and the mother come from the calving and change only there. */
  | 'BIRTH_FROM_CALVING';
