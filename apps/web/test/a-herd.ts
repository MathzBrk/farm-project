import type { PhotosHere } from '@/herd/animal-view';
import type { Herd } from '@/herd/herd-context';

/** A phone that has no photo and receives none. */
export const NO_PHOTOS: PhotosHere = { small: new Map(), isReceiving: false };

/** A herd that only shows what the test puts in it and accepts every record. */
export const aHerd = (herd: Partial<Herd> = {}): Herd => ({
  today: '2026-12-14',
  farm: { name: 'Fazenda Boa Vista', photo: '/farm.jpg' },
  animals: [],
  recent: [],
  semenNames: [],
  markOpened: () => undefined,
  members: [{ id: 'rosana', name: 'Rosana' }],
  takesPhotos: true,
  sending: { status: 'sent', count: 0, photoCount: 0 },
  sendNow: () => undefined,
  notices: [],
  dismissNotice: () => undefined,
  member: { id: 'rosana', name: 'Rosana' },
  memberName: () => 'Rosana',
  readPhoto: () => Promise.resolve(null),
  check: () => null,
  record: () => Promise.resolve(null),
  ...herd,
});
