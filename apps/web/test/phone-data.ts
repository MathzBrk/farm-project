import type { SignInResponse } from '@family-herd/contracts/access';

import type { HerdOperation } from '@/herd/operations';
import { newId } from '@/lib/new-id';
import type { PhotoFiles } from '@/lib/reduce-image';
import { ANIMAL, FARM_ID, MEMBER } from '@/mock/sample-ids';
import type { NewEntry, PhoneSession } from '@/phone/phone-store';

/** Rosana, on the farm of the sample. */
export const aSession = (session: Partial<PhoneSession> = {}): PhoneSession => ({
  ...aSignIn(),
  ...session,
});

/** What the server answers when Rosana enters. */
export const aSignIn = (signIn: Partial<SignInResponse> = {}): SignInResponse => ({
  token: 'token',
  person: { id: MEMBER.rosana, name: 'Rosana' },
  farm: { id: FARM_ID, name: 'Fazenda Boa Vista' },
  ...signIn,
});

export const noteOf = (body: string): HerdOperation<'registerNote'> => ({
  type: 'registerNote',
  data: { noteId: newId(), animalId: ANIMAL.mimosa, body, notedOn: '2026-12-14' },
});

/** A note about Mimosa, already recorded. */
export const aNote = (body: string): NewEntry => ({
  animal: 'Mimosa',
  operation: { ...noteOf(body), id: newId(), registeredAt: '2026-12-14T12:00:00.000Z' },
});

/** The files of a photo, as the form prepares them. */
export const photoFiles = (name = 'cow'): PhotoFiles => ({
  full: new Blob([`full ${name}`], { type: 'image/jpeg' }),
  small: new Blob([`small ${name}`], { type: 'image/jpeg' }),
});

export const photoOf = (photoId: string): HerdOperation<'registerPhoto'> => ({
  type: 'registerPhoto',
  data: { photoId, animalId: ANIMAL.mimosa, takenOn: '2026-12-14' },
});

/** A photo of Mimosa, already recorded. */
export const aPhoto = (photoId: string): NewEntry => ({
  animal: 'Mimosa',
  operation: { ...photoOf(photoId), id: newId(), registeredAt: '2026-12-14T12:00:00.000Z' },
});
