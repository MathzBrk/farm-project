import { type ReactNode, useCallback, useMemo, useState } from 'react';

import { type Herd, HerdContext } from '@/herd/herd-context';
import { readHerd, withRecent } from '@/herd/herd-reading';
import type { HerdOperation } from '@/herd/operations';
import { recordAll } from '@/herd/recorder';
import { useToday } from '@/herd/use-today';
import type { PhotoFiles } from '@/lib/reduce-image';
import { ApiClient } from '@/phone/api-client';

import { sampleHerd } from './sample-herd';
import { ANIMAL, MEMBER } from './sample-ids';
import { SAMPLE_PHOTOS } from './sample-photos';
import { useSimulatedSending } from './use-simulated-sending';

/** The small image of each photo, by its address, and how to read its file. */
interface SamplePhotos {
  readonly small: ReadonlyMap<string, string>;
  readonly files: ReadonlyMap<string, Blob>;
}

const FIRST_PHOTOS: SamplePhotos = {
  small: new Map(SAMPLE_PHOTOS.map(({ id, urls }) => [id, urls.small])),
  files: new Map(),
};

/** Keeps the sample herd in memory: a reload starts it over. */
export function SampleHerd({ children }: { readonly children: ReactNode }) {
  const today = useToday();
  const [data, setData] = useState(() => sampleHerd(today));
  const { small, readPhoto, keepPhotos } = useSamplePhotos();
  const [farmCoverId, setFarmCoverId] = useState<string | null>(null);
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
function useSamplePhotos() {
  const [{ small, files }, setPhotos] = useState(FIRST_PHOTOS);
  const readPhoto = useCallback(
    (photoId: string) => {
      const file = files.get(photoId);
      return file ? Promise.resolve(file) : readSamplePhoto(photoId);
    },
    [files],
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
async function readSamplePhoto(photoId: string): Promise<Blob | null> {
  const photo = SAMPLE_PHOTOS.find(({ id }) => id === photoId);
  if (!photo) return null;
  const answer = await new ApiClient('').receivePhotoFile(photo.urls.full);
  return answer.ok ? answer.value : null;
}
