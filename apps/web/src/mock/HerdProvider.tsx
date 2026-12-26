import { type ReactNode, useEffect, useMemo, useState } from 'react';

import { animalViews, type PhotoUrls } from '@/herd/animal-view';
import { localDateOf } from '@/herd/dates';
import { type Herd, HerdContext } from '@/herd/herd-context';
import type { HerdOperation } from '@/herd/operations';

import { recordAll } from './recorder';
import { sampleHerd } from './sample-herd';
import { MEMBER } from './sample-ids';
import { SAMPLE_PHOTOS } from './sample-photos';

const SAMPLE_URLS = new Map(SAMPLE_PHOTOS.map(({ id, urls }) => [id, urls]));

/** Keeps the sample herd in memory: a reload starts it over. */
export function HerdProvider({ children }: { readonly children: ReactNode }) {
  const [today, setToday] = useState(() => localDateOf(new Date()));
  const [data, setData] = useState(() => sampleHerd(today));
  const [photoUrls, setPhotoUrls] = useState<ReadonlyMap<string, PhotoUrls>>(SAMPLE_URLS);

  // A phone can keep the app open for days.
  useEffect(() => {
    const updateToday = () => {
      setToday(localDateOf(new Date()));
    };
    document.addEventListener('visibilitychange', updateToday);
    return () => {
      document.removeEventListener('visibilitychange', updateToday);
    };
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
      today,
      farm: data.farm,
      animals: animalViews(data, photoUrls, today),
      member,
      memberName: (memberId) => data.members.find(({ id }) => id === memberId)?.name ?? '',
      check: (operations) => {
        const outcome = attempt(operations);
        return outcome.ok ? null : outcome.error;
      },
      record: (operations, photos = new Map()) => {
        const outcome = attempt(operations);
        if (!outcome.ok) return outcome.error;
        setData(outcome.value);
        const urls = urlsOf(photos);
        setPhotoUrls((known) => new Map([...known, ...urls]));
        return null;
      },
    };
  }, [data, photoUrls, today]);

  return <HerdContext value={herd}>{children}</HerdContext>;
}

const urlsOf = (photos: ReadonlyMap<string, File>) =>
  [...photos].map(([id, file]): [string, PhotoUrls] => {
    const url = URL.createObjectURL(file);
    return [id, { full: url, small: url }];
  });
