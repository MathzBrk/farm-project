/** Public surface of the herd context: the API and the PWA import only from here. */
export { addDays, daysBetween, type LocalDate } from '../local-date';
export type { Result } from '../result';
export { availableActions, nursingCalves } from './actions';
export { type Parents, registerAnimal, updateAnimal } from './animal';
export { breedingState, calvingEstimate, femaleKind } from './breeding-state';
export { type CalvingWithCalves, registerCalving, registerWeaning } from './calving';
export { type CorrectedEvent, correctEventDate, type DatedTarget } from './correct-date';
export type * from './derived';
export type * from './errors';
export { registerExit, undoExit } from './exit';
export { fatherOf, suggestFatherNames } from './father';
export { hasBreedingEvents } from './history';
export type * from './inputs';
export { registerNote, updateNote } from './note';
export { coverPhoto, registerPhoto, setCoverPhoto } from './photo';
export {
  correctInseminationFather,
  registerInsemination,
  registerPregnancy,
  registerPregnancyLoss,
} from './pregnancy';
export type * from './records';
export { plainText } from './text';
export { type UndoneRecord, undoRecord, type UndoTarget } from './undo';
