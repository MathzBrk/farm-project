import { ANIMAL } from './demo-ids';

/** The app of the families, where a visitor comes from and goes back to. */
export const FAMILY_APP = 'https://app.cadernodocurral.com.br';

/** The screens that a visitor may start from. */
export const START = {
  home: '/',
  estrela: `/animals/${ANIMAL.estrela}`,
  calving: `/animals/${ANIMAL.estrela}/calving`,
  due: '/events/due',
} as const;
