import { describe, expect, it } from 'vitest';

import { sampleHerd } from '@/mock/sample-herd';
import { ANIMAL } from '@/mock/sample-ids';

import { aCow } from '../../test/a-cow';
import { NO_PHOTOS } from '../../test/a-herd';
import { anAnimal } from '../../test/an-animal';
import { type AnimalView, animalViews } from './animal-view';
import { historyOf } from './history';

const TODAY = '2026-12-14';
const by = { registeredBy: 'junior', registeredAt: '2026-01-01T12:00:00.000Z' };
const viewOf = (id: string) =>
  animalViews(sampleHerd(TODAY), NO_PHOTOS, TODAY).filter((view) => view.id === id);

const withRecords = (records: AnimalView['records']): AnimalView[] =>
  viewOf(ANIMAL.boneca).map((view) => ({ ...view, records }));

describe('historyOf', () => {
  it('has every event once, latest first', () => {
    const [mimosa] = viewOf(ANIMAL.mimosa);

    const history = mimosa ? historyOf(mimosa) : [];

    expect(history.map(({ date, title, details }) => [date, title, details])).toEqual([
      ['2026-10-02', 'Ficou prenhe', null],
      ['2026-08-14', 'Inseminação', 'Sêmen Jaguar'],
      ['2026-01-20', 'Pariu', 'Nasceu a Pintada'],
      ['2025-05-20', 'Ficou prenhe', null],
      ['2025-04-11', 'Inseminação', 'Sêmen Jaguar'],
      ['2025-03-22', 'Inseminação', 'Sêmen Jaguar'],
      ['2024-01-05', 'Pariu', 'Nasceu o Fumaça'],
      ['2023-05-05', 'Ficou prenhe', null],
      ['2023-03-28', 'Inseminação', 'Sêmen Apolo'],
      ['2019-09-20', 'Desmamou', null],
      ['2019-03-12', 'Nasceu', 'Filha da Boneca'],
    ]);
  });

  it('has no details for a calving without the calves written down', () => {
    const calving = {
      ...by,
      id: 'calving',
      cowId: 'animal',
      inseminationId: null,
      occurredOn: '2020-05-10',
      stillbornCount: 0,
    };
    const [cow] = withRecords(aCow({ calvings: [calving] }));

    const history = cow ? historyOf(cow) : [];

    expect(history).toMatchObject([{ title: 'Pariu', details: null }]);
  });

  it('tells twins, a stillborn calf, a loss and an exit', () => {
    const calving = { id: 'c', cowId: 'animal', inseminationId: null, stillbornCount: 1, ...by };
    const cow = aCow({
      animal: anAnimal({
        exit: { reason: 'died', deathCause: 'Cobra', leftOn: '2026-12-01', ...by },
      }),
      pregnancyLosses: [
        { id: 'l', cowId: 'animal', pregnancyId: 'p', occurredOn: '2026-11-01', ...by },
      ],
      calvings: [{ ...calving, occurredOn: '2025-05-01' }],
      offspring: ['Lua', 'Sol'].map((name) => ({
        animal: anAnimal({ id: name, name, calvingId: 'c' }),
        weaning: null,
        hasBreedingEvents: false,
      })),
    });
    const [view] = withRecords(cow);

    const history = view ? historyOf(view) : [];

    expect(history.map(({ title, details }) => [title, details])).toEqual([
      ['Morreu', 'Cobra'],
      ['Perdeu a cria', null],
      ['Pariu', 'Nasceram a Lua e a Sol · 1 nasceu morto'],
    ]);
  });

  it('keeps the events of one day in the order they were recorded', () => {
    const event = { cowId: 'animal', fatherName: null, occurredOn: '2026-12-01' };
    const morning = { ...event, id: 'z', ...by };
    const afternoon = { ...event, id: 'a', ...by, registeredAt: '2026-01-01T18:00:00.000Z' };
    const [view] = withRecords(aCow({ inseminations: [morning, afternoon] }));

    const history = view ? historyOf(view) : [];

    expect(history.map(({ id }) => id)).toEqual(['a', 'z']);
  });

  it('puts a pregnancy after its insemination when one save recorded both', () => {
    const event = { cowId: 'animal', ...by };
    const insemination = { ...event, id: 'z', fatherName: null, occurredOn: '2026-12-01' };
    const pregnancy = { ...event, id: 'a', inseminationId: 'z', confirmedOn: '2026-12-01' };
    const [view] = withRecords(aCow({ inseminations: [insemination], pregnancies: [pregnancy] }));

    const history = view ? historyOf(view) : [];

    expect(history.map(({ title }) => title)).toEqual(['Ficou prenhe', 'Inseminação']);
  });
});
