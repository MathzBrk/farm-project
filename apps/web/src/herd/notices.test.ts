import { describe, expect, it } from 'vitest';

import { noticeOf } from './notices';
import type { HerdOperation, RecordedOperation } from './operations';

const TODAY = '2026-12-14';
const recorded = (operation: HerdOperation): RecordedOperation => ({
  ...operation,
  id: 'operation',
  registeredAt: '2026-12-12T15:00:00.000Z',
});

const insemination = recorded({
  type: 'registerInsemination',
  data: { inseminationId: 'i', cowId: 'cow', fatherName: null, occurredOn: '2026-12-10' },
});

const WITH_A_DAY: [string, HerdOperation][] = [
  [
    'Ficou prenhe · Boneca · 03/12',
    {
      type: 'registerPregnancy',
      data: { pregnancyId: 'p', cowId: 'cow', inseminationId: 'i', confirmedOn: '2026-12-03' },
    },
  ],
  [
    'Saiu da fazenda · Boneca · Ontem',
    {
      type: 'registerExit',
      data: { animalId: 'cow', leftOn: '2026-12-13', reason: 'died', deathCause: null },
    },
  ],
  [
    'Foto · Boneca · 05/12',
    { type: 'registerPhoto', data: { photoId: 'p', animalId: 'cow', takenOn: '2026-12-05' } },
  ],
  [
    'Anotação · Boneca · Hoje',
    {
      type: 'registerNote',
      data: { noteId: 'n', animalId: 'cow', body: 'Mancando', notedOn: '2026-12-14' },
    },
  ],
];

const WITHOUT_A_DAY: [string, HerdOperation][] = [
  ['Voltou para o rebanho · Boneca · 12/12', { type: 'undoExit', data: { animalId: 'cow' } }],
  [
    'Mudança nos dados · Boneca · 12/12',
    { type: 'updateAnimal', data: { animalId: 'cow', changes: { name: 'Lua' } } },
  ],
  [
    'Foto principal · Boneca · 12/12',
    { type: 'setCoverPhoto', data: { animalId: 'cow', photoId: 'p' } },
  ],
  [
    'Foto apagada · Boneca · 12/12',
    { type: 'voidRecord', data: { recordType: 'photo', recordId: 'p' } },
  ],
];

describe('noticeOf', () => {
  it('says what it was, the animal, the day and the reason', () => {
    const notice = noticeOf(
      { id: 7, operation: insemination, animal: 'Boneca', code: 'AFTER_EXIT' },
      TODAY,
    );

    expect(notice).toEqual({
      id: 7,
      title: 'Inseminação · Boneca · 10/12',
      reason: 'Nesse dia o animal já não estava na fazenda.',
    });
  });

  it('says that a new animal was kept without its tag', () => {
    const arrival = recorded({
      type: 'registerAnimal',
      data: {
        animalId: 'lua',
        name: 'Lua',
        earTag: '15',
        sex: 'F',
        breed: null,
        bornOn: null,
        motherId: null,
        calvingId: null,
        fatherName: null,
      },
    });

    const notice = noticeOf(
      { id: 7, operation: arrival, animal: 'Lua', code: 'EAR_TAG_TAKEN' },
      TODAY,
    );

    expect(notice.reason).toBe(
      'Foi guardado, mas ficou sem brinco: esse número já é de outro animal.',
    );
  });

  it('says that a changed tag stayed as it was', () => {
    const change = recorded({
      type: 'updateAnimal',
      data: { animalId: 'lua', changes: { earTag: '15' } },
    });

    const notice = noticeOf(
      { id: 7, operation: change, animal: 'nº 12', code: 'EAR_TAG_TAKEN' },
      TODAY,
    );

    expect(notice.reason).toBe('O número do brinco não mudou: esse número já é de outro animal.');
  });

  it('says that the photo chosen as the main one is gone', () => {
    const choice = recorded({ type: 'setCoverPhoto', data: { animalId: 'cow', photoId: 'p' } });

    const notice = noticeOf(
      { id: 7, operation: choice, animal: 'Boneca', code: 'RECORD_NOT_FOUND' },
      TODAY,
    );

    expect(notice.reason).toBe('Essa foto já tinha sido apagada.');
  });

  it('says which name of the farm was not accepted', () => {
    const rename = recorded({ type: 'renameFarm', data: { name: 'Sítio Novo' } });

    const notice = noticeOf(
      { id: 7, operation: rename, animal: 'Sítio Novo', code: 'INVALID_OPERATION' },
      TODAY,
    );

    expect(notice).toEqual({
      id: 7,
      title: 'Nome da fazenda · Sítio Novo · 12/12',
      reason: 'Não deu para guardar do jeito que foi anotado. Anote de novo.',
    });
  });

  it.each(WITH_A_DAY)('shows the day it happened: %s', (title, operation) => {
    const notice = noticeOf(
      { id: 7, operation: recorded(operation), animal: 'Boneca', code: 'RECORD_NOT_FOUND' },
      TODAY,
    );

    expect(notice.title).toBe(title);
  });

  it.each(WITHOUT_A_DAY)('shows the day it was recorded: %s', (title, operation) => {
    const notice = noticeOf(
      { id: 7, operation: recorded(operation), animal: 'Boneca', code: 'RECORD_NOT_FOUND' },
      TODAY,
    );

    expect(notice.title).toBe(title);
  });
});
