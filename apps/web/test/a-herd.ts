import type { PhotosHere } from '@/herd/animal-view';
import type { Herd } from '@/herd/herd-context';

/** A phone that has no photo and receives none. */
export const NO_PHOTOS: PhotosHere = { small: new Map(), isReceiving: false, farmCoverId: null };

/** A herd that only shows what the test puts in it and accepts every record. */
export const aHerd = (herd: Partial<Herd> = {}): Herd => ({
  today: '2026-12-14',
  farm: { name: 'Fazenda Boa Vista', cover: null },
  animals: [],
  recent: [],
  semenNames: [],
  markOpened: () => undefined,
  members: [{ id: 'rosana', name: 'Rosana' }],
  sending: { status: 'sent', count: 0, photoCount: 0 },
  sendNow: () => undefined,
  notices: [],
  dismissNotice: () => undefined,
  member: { id: 'rosana', name: 'Rosana' },
  memberName: () => 'Rosana',
  readPhoto: () => Promise.resolve(null),
  check: () => null,
  record: () => Promise.resolve(null),
  setFarmCover: () => Promise.resolve(null),
  ...herd,
});
