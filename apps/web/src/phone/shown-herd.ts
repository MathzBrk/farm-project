import type { PullResponse } from '@family-herd/contracts/sync';

import { replay } from '@/herd/replay';

import type { PhoneData } from './phone-store';

/** What the screens show: the last farm received, with the records of this phone on top. */
export function shownHerd({ herd, session, queue }: PhoneData): PullResponse | null {
  if (!herd || !session) return null;
  return replay(
    herd,
    queue.map(({ operation }) => operation),
    session.person.id,
  );
}
