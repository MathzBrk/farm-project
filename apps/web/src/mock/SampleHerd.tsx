import { type ReactNode, useCallback, useMemo, useState } from 'react';

import type { PhotoUrls } from '@/herd/animal-view';
import { type Herd, HerdContext } from '@/herd/herd-context';
import { readHerd, withRecent } from '@/herd/herd-reading';
import type { HerdOperation } from '@/herd/operations';
import { recordAll } from '@/herd/recorder';
import { useToday } from '@/herd/use-today';
import type { PhotoFiles } from '@/lib/reduce-image';

import { sampleHerd } from './sample-herd';
import { ANIMAL, MEMBER } from './sample-ids';
import { SAMPLE_PHOTOS } from './sample-photos';
import { useSimulatedSending } from './use-simulated-sending';

const SAMPLE_URLS = new Map(SAMPLE_PHOTOS.map(({ id, urls }) => [id, urls]));

/** Keeps the sample herd in memory: a reload starts it over. */
export function SampleHerd({ children }: { readonly children: ReactNode }) {
  const today = useToday();
  const [data, setData] = useState(() => sampleHerd(today));
  const [photoUrls, setPhotoUrls] = useState<ReadonlyMap<string, PhotoUrls>>(SAMPLE_URLS);
  const [recentIds, setRecentIds] = useState<readonly string[]>([
    ANIMAL.estrela,
    ANIMAL.mimosa,
    ANIMAL.pintada,
  ]);
  const { sending, addWaiting, sendNow } = useSimulatedSending(2);

  const markOpened = useCallback((animalId: string) => {
    setRecentIds((ids) => withRecent(ids, animalId));
  }, []);

  const herd = useMemo<Herd>(() => {
    const member = data.members.find(({ id }) => id === MEMBER.rosana);
    if (!member) throw new Error('The person on this phone is not in the farm');
    const attempt = (operations: readonly HerdOperation[]) =>
      recordAll(data, operations, {
        today,
        registeredBy: member.id,
        registeredAt: new Date().toISOString(),
      });
    return {
      ...readHerd(data, { today, photoUrls, recentIds }),
      markOpened,
      member,
      takesPhotos: true,
      sending,
      sendNow,
      notices: [],
      dismissNotice: () => undefined,
      check: (operations) => {
        const outcome = attempt(operations);
        return outcome.ok ? null : outcome.error;
      },
      record: (operations, photos = new Map()) => {
        const outcome = attempt(operations);
        if (!outcome.ok) return Promise.resolve(outcome.error);
        setData(outcome.value);
        addWaiting();
        const urls = urlsOf(photos);
        setPhotoUrls((known) => new Map([...known, ...urls]));
        return Promise.resolve(null);
      },
    };
  }, [data, photoUrls, today, recentIds, markOpened, sending, addWaiting, sendNow]);

  return <HerdContext value={herd}>{children}</HerdContext>;
}

const urlsOf = (photos: ReadonlyMap<string, PhotoFiles>) =>
  [...photos].map(([id, { full, small }]): [string, PhotoUrls] => [
    id,
    { full: URL.createObjectURL(full), small: URL.createObjectURL(small) },
  ]);
