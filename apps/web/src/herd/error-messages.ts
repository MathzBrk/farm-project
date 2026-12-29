import type { HerdErrorCode } from '@family-herd/domain/herd';

/** Why something cannot be recorded, in words the family uses. */
export const ERROR_MESSAGES: Record<HerdErrorCode, string> = {
  RECORD_NOT_FOUND: 'Não achamos esse animal ou o que foi anotado dele.',
  NOT_FEMALE: 'Isso só vale para uma fêmea.',
  DIFFERENT_COW: 'Isso foi anotado em outra vaca.',
  OWN_MOTHER: 'Esse animal não pode ser a mãe.',
  DATE_IN_FUTURE: 'Esse dia ainda não chegou.',
  DATE_OUT_OF_ORDER: 'Esse dia não combina com o que já foi anotado.',
  AFTER_EXIT: 'Nesse dia o animal já não estava na fazenda.',
  ALREADY_RECORDED: 'Isso já foi anotado.',
  HAS_LINKED_RECORDS: 'Não dá para mudar: já tem coisa anotada depois disso.',
  BIRTH_FROM_CALVING: 'O nascimento só muda no parto da mãe.',
};

/** For who already left the form, so there is nothing to offer. */
export const NO_SPACE_MESSAGE = 'A foto não coube neste celular. Nada foi salvo.';

export const NOT_SAVED_MESSAGE = 'Não deu para salvar neste celular. Tente de novo.';
