import { suggestFatherNames } from '@family-herd/domain/herd';
import { type ReactNode, useCallback, useEffect, useMemo, useState } from 'react';

import { animalViews, type PhotoUrls } from '@/herd/animal-view';
import { localDateOf } from '@/herd/dates';
import { type Herd, HerdContext } from '@/herd/herd-context';
import type { HerdOperation } from '@/herd/operations';

import farmPhoto from './photos/herd.jpg';
import { recordAll } from './recorder';
import { sampleHerd } from './sample-herd';
import { ANIMAL, MEMBER } from './sample-ids';
import { SAMPLE_PHOTOS } from './sample-photos';
import { useSimulatedSending } from './use-simulated-sending';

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

  const [recentIds, setRecentIds] = useState<readonly string[]>([
    ANIMAL.estrela,
    ANIMAL.mimosa,
    ANIMAL.pintada,
  ]);

  const { sending, addWaiting, sendNow } = useSimulatedSending(2);

  const markOpened = useCallback((animalId: string) => {
    setRecentIds((ids) => [animalId, ...ids.filter((id) => id !== animalId)].slice(0, 3));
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
    const animals = animalViews(data, photoUrls, today);
    return {
      today,
      farm: { name: data.farm.name, photo: farmPhoto },
      animals,
      recent: recentIds.flatMap((recentId) => animals.find(({ id }) => id === recentId) ?? []),
      markOpened,
      semenNames: suggestFatherNames(data.inseminations, data.animals),
      members: data.members,
      member,
      sending,
      sendNow,
      memberName: (memberId) => data.members.find(({ id }) => id === memberId)?.name ?? '',
      check: (operations) => {
        const outcome = attempt(operations);
        return outcome.ok ? null : outcome.error;
      },
      record: (operations, photos = new Map()) => {
        const outcome = attempt(operations);
        if (!outcome.ok) return outcome.error;
        setData(outcome.value);
        addWaiting();
        const urls = urlsOf(photos);
        setPhotoUrls((known) => new Map([...known, ...urls]));
        return null;
      },
    };
  }, [data, photoUrls, today, recentIds, markOpened, sending, addWaiting, sendNow]);

  return <HerdContext value={herd}>{children}</HerdContext>;
}

const urlsOf = (photos: ReadonlyMap<string, File>) =>
  [...photos].map(([id, file]): [string, PhotoUrls] => {
    const url = URL.createObjectURL(file);
    return [id, { full: url, small: url }];
  });
