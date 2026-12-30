import type { RejectionCode, WarningCode } from '@family-herd/contracts/sync';
import type { LocalDate } from '@family-herd/domain/herd';

import { localDateOf, recentDay } from './dates';
import { ERROR_MESSAGES } from './error-messages';
import type { HerdOperation, RecordedOperation } from './operations';

/** Something that the family does not have as it was recorded, in words. */
export interface Notice {
  readonly id: number;
  /** "Inseminação · Boneca · 10/12" */
  readonly title: string;
  readonly reason: string;
}

interface NoticeFacts {
  readonly id: number;
  readonly operation: RecordedOperation;
  readonly animal: string;
  readonly code: RejectionCode | WarningCode;
}

export function noticeOf({ id, operation, animal, code }: NoticeFacts, today: LocalDate): Notice {
  const title = [TITLES[operation.type], animal, recentDay(dayOf(operation), today)].join(' · ');
  return { id, title, reason: reasonOf(code, operation) };
}

/** Some reasons depend on what was recorded: a changed tag stays as it was, a new one is left out. */
function reasonOf(code: NoticeFacts['code'], { type }: RecordedOperation): string {
  if (code === 'EAR_TAG_TAKEN' && type === 'updateAnimal') {
    return 'O número do brinco não mudou: esse número já é de outro animal.';
  }
  if (code === 'RECORD_NOT_FOUND' && type === 'setCoverPhoto') {
    return 'Essa foto já tinha sido apagada.';
  }
  return REASONS[code];
}

const TITLES: Record<HerdOperation['type'], string> = {
  registerAnimal: 'Animal novo',
  updateAnimal: 'Mudança nos dados',
  registerExit: 'Saiu da fazenda',
  undoExit: 'Voltou para o rebanho',
  registerInsemination: 'Inseminação',
  registerPregnancy: 'Ficou prenhe',
  registerPregnancyLoss: 'Perdeu a cria',
  registerCalving: 'Parto',
  registerWeaning: 'Desmamou',
  correctInseminationFather: 'Pai da cria',
  registerPhoto: 'Foto',
  setCoverPhoto: 'Foto principal',
  voidRecord: 'Foto apagada',
  registerNote: 'Anotação',
  renameFarm: 'Nome da fazenda',
};

const REASONS: Record<NoticeFacts['code'], string> = {
  ...ERROR_MESSAGES,
  INVALID_OPERATION: 'Não deu para guardar do jeito que foi anotado. Anote de novo.',
  EAR_TAG_TAKEN: 'Foi guardado, mas ficou sem brinco: esse número já é de outro animal.',
};

/** The day it happened or, when it has none, the day it was recorded. */
function dayOf({ data, registeredAt }: RecordedOperation): LocalDate {
  if ('occurredOn' in data) return data.occurredOn;
  if ('confirmedOn' in data) return data.confirmedOn;
  if ('leftOn' in data) return data.leftOn;
  if ('takenOn' in data) return data.takenOn;
  if ('notedOn' in data) return data.notedOn;
  return localDateOf(new Date(registeredAt));
}
