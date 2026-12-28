import type { Herd } from '@/herd/herd-context';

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
  sending: { status: 'sent', count: 0 },
  sendNow: () => undefined,
  notices: [],
  dismissNotice: () => undefined,
  member: { id: 'rosana', name: 'Rosana' },
  memberName: () => 'Rosana',
  check: () => null,
  record: () => Promise.resolve(null),
  ...herd,
});
