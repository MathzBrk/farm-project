import { type ReactNode, useCallback, useMemo, useState } from 'react';

import { type Herd, HerdContext } from '@/herd/herd-context';
import { readHerd, withRecent } from '@/herd/herd-reading';
import type { HerdOperation } from '@/herd/operations';
import { recordAll } from '@/herd/recorder';
import { useToday } from '@/herd/use-today';
import type { PhotoFiles } from '@/lib/reduce-image';
import { ApiClient } from '@/phone/api-client';

import { DESIGN_SAMPLE, type Sample } from './sample';
import { useSimulatedSending } from './use-simulated-sending';

/** The small image of each photo, by its address, and how to read its file. */
interface SamplePhotos {
  readonly small: ReadonlyMap<string, string>;
  readonly files: ReadonlyMap<string, Blob>;
}

interface SampleHerdProps {
  readonly sample?: Sample;
  readonly children: ReactNode;
}

/** Keeps a sample herd in memory: a reload starts it over. */
export function SampleHerd({ sample = DESIGN_SAMPLE, children }: SampleHerdProps) {
  const { memberId } = sample;
  const today = useToday();
  const [data, setData] = useState(() => sample.herdOn(today));
  const { small, readPhoto, keepPhotos } = useSamplePhotos(sample.photos);
  const [farmCoverId, setFarmCoverId] = useState<string | null>(null);
  const [recentIds, setRecentIds] = useState(sample.openedIds);
  const { sending, addWaiting, sendNow } = useSimulatedSending(sample.waitingCount);

  const markOpened = useCallback((animalId: string) => {
    setRecentIds((ids) => withRecent(ids, animalId));
  }, []);

  const herd = useMemo<Herd>(() => {
    const member = data.members.find(({ id }) => id === memberId);
    if (!member) throw new Error('The person on this phone is not in the farm');
    const attempt = (operations: readonly HerdOperation[]) =>
      recordAll(data, operations, {
        today,
        registeredBy: member.id,
        registeredAt: new Date().toISOString(),
      });
    return {
      ...readHerd(data, {
        today,
        photosHere: { small, isReceiving: false, farmCoverId },
        recentIds,
      }),
      markOpened,
      readPhoto,
      member,
      sending,
      sendNow,
      notices: [],
      dismissNotice: () => undefined,
      check: (operations) => {
        const outcome = attempt(operations);
        return outcome.ok ? null : outcome.error;
      },
      record: (operations, chosen = new Map()) => {
        const outcome = attempt(operations);
        if (!outcome.ok) return Promise.resolve(outcome.error);
        setData(outcome.value);
        // One for each save, as the person sees it, and one for each photo.
        const hasMore = operations.some(({ type }) => type !== 'registerPhoto');
        addWaiting({ count: hasMore ? 1 : 0, photoCount: chosen.size });
        keepPhotos(chosen);
        return Promise.resolve(null);
      },
      setFarmCover: (photoId, files) => {
        keepPhotos(new Map([[photoId, files]]));
        setFarmCoverId(photoId);
        addWaiting({ count: 0, photoCount: 1 });
        return Promise.resolve(null);
      },
    };
  }, [
    data,
    memberId,
    small,
    farmCoverId,
    today,
    recentIds,
    markOpened,
    readPhoto,
    keepPhotos,
    sending,
    addWaiting,
    sendNow,
  ]);

  return <HerdContext value={herd}>{children}</HerdContext>;
}

/** The photos of the sample, and those chosen since the app was opened. */
function useSamplePhotos(photos: Sample['photos']) {
  const [{ small, files }, setPhotos] = useState<SamplePhotos>(() => ({
    small: new Map(photos.map(({ id, urls }) => [id, urls.small])),
    files: new Map(),
  }));
  const readPhoto = useCallback(
    (photoId: string) => {
      const file = files.get(photoId);
      return file ? Promise.resolve(file) : readSamplePhoto(photos, photoId);
    },
    [files, photos],
  );
  const keepPhotos = useCallback((chosen: ReadonlyMap<string, PhotoFiles>) => {
    // Here and not in the updater, which must be pure: React may run it twice.
    const addresses = [...chosen].map(addressOf);
    setPhotos((known) => ({
      small: new Map([...known.small, ...addresses]),
      files: new Map([...known.files, ...[...chosen].map(fileOf)]),
    }));
  }, []);
  return { small, readPhoto, keepPhotos };
}

const addressOf = ([id, files]: [string, PhotoFiles]): [string, string] => [
  id,
  URL.createObjectURL(files.small),
];
const fileOf = ([id, files]: [string, PhotoFiles]): [string, Blob] => [id, files.full];

/** The photos of the sample are files of the app. */
async function readSamplePhoto(photos: Sample['photos'], photoId: string): Promise<Blob | null> {
  const photo = photos.find(({ id }) => id === photoId);
  if (!photo) return null;
  const answer = await new ApiClient('').receivePhotoFile(photo.urls.full);
  return answer.ok ? answer.value : null;
}
