import { useCallback } from 'react';
import { Link, useLocation } from 'react-router';

import { RegisteredBy } from '@/components/RegisteredBy';
import type { AnimalView, PhotoView } from '@/herd/animal-view';
import { fullDate } from '@/herd/dates';
import { useHerd } from '@/herd/herd-context';
import { historyOf } from '@/herd/history';

export function HistoryTab({ animal }: { readonly animal: AnimalView }) {
  const entries = historyOf(animal);
  if (entries.length === 0 && animal.photos.length === 0) {
    return <p className="py-2.5 text-md text-muted-foreground">Nada anotado ainda.</p>;
  }
  return (
    <div className="flex flex-col gap-3.5">
      <Photos animal={animal} />
      <ol>
        {entries.map(({ id, date, title, details, registeredBy }) => (
          <li key={id} className="flex flex-wrap gap-x-3.5 border-b py-3">
            <p className="w-[6.3em] shrink-0 pt-0.5 text-sm text-muted-foreground">
              {fullDate(date)}
            </p>
            <div className="flex min-w-[min(9rem,100%)] flex-1 flex-col gap-0.5">
              <p className="text-lg font-semibold">{title}</p>
              {details && <p className="text-md text-[#3f3f46]">{details}</p>}
              <RegisteredBy memberId={registeredBy} />
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

/**
 * How far to the side the photos were, by visit. The browser only remembers the place of the page,
 * and closing a photo must bring back the one that was opened.
 */
const placeOfVisit = new Map<string, number>();

function missingText(missing: PhotoView['missing'], author: string): string {
  if (missing === 'not-sent') return `Ainda não chegou do celular de ${author}`;
  return missing === 'receiving' ? 'Chegando…' : 'Aparece quando tiver internet';
}

/** From the latest to the first, to see how the animal grew. */
function Photos({ animal: { id, label, photos } }: { readonly animal: AnimalView }) {
  const { memberName } = useHerd();
  const { key } = useLocation();
  const returnToPlace = useCallback(
    (list: HTMLUListElement | null) => {
      if (list) list.scrollLeft = placeOfVisit.get(key) ?? 0;
    },
    [key],
  );
  if (photos.length === 0) return null;
  return (
    <ul
      ref={returnToPlace}
      onScroll={({ currentTarget }) => placeOfVisit.set(key, currentTarget.scrollLeft)}
      className="-mx-5 flex scrollbar-none gap-2.5 overflow-x-auto px-5"
    >
      {photos.map(({ photo, small, missing }) => (
        <li key={photo.id} className="flex w-35 shrink-0 flex-col gap-1">
          {small === null ? (
            <p className="flex h-26 w-35 items-center justify-center rounded-lg bg-muted px-2.5 text-center text-xs text-muted-foreground">
              {missingText(missing, memberName(photo.registeredBy))}
            </p>
          ) : (
            <Link
              to={`/animals/${id}/photos/${photo.id}`}
              className="rounded-lg outline-ring -outline-offset-3 focus-visible:outline-3"
            >
              <img
                src={small}
                alt={`Foto de ${label} em ${fullDate(photo.takenOn)}`}
                className="h-26 w-35 rounded-lg object-cover"
              />
            </Link>
          )}
          <p className="text-xs text-muted-foreground">
            {fullDate(photo.takenOn)} · {memberName(photo.registeredBy)}
          </p>
        </li>
      ))}
    </ul>
  );
}
