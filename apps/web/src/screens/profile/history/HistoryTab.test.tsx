import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';

import { animalViews } from '@/herd/animal-view';
import { HerdContext } from '@/herd/herd-context';
import { sampleHerd } from '@/mock/sample-herd';
import { ANIMAL } from '@/mock/sample-ids';

import { aHerd } from '../../../../test/a-herd';
import { HistoryTab } from './HistoryTab';

/** The history of Morena, whose only photo is not on this phone. */
function historyWithoutThePhoto(uploadedAt: string | null, isReceiving: boolean) {
  const farm = sampleHerd('2026-12-14');
  const photos = farm.photos.slice(0, 1).map((photo) => ({
    ...photo,
    animalId: ANIMAL.morena,
    takenOn: '2026-06-01',
    uploadedAt,
  }));
  const views = animalViews(
    { ...farm, photos },
    { small: new Map(), isReceiving, farmCoverId: null },
    '2026-12-14',
  );
  return (
    <HerdContext value={aHerd()}>
      <MemoryRouter>
        {views
          .filter(({ id }) => id === ANIMAL.morena)
          .map((animal) => (
            <HistoryTab key={animal.id} animal={animal} />
          ))}
      </MemoryRouter>
    </HerdContext>
  );
}

const UPLOADED = '2026-06-01T12:00:00.000Z';

describe('HistoryTab, with a photo that is not here', () => {
  it.each([
    ['is on its way', UPLOADED, true, 'Chegando…'],
    ['needs internet', UPLOADED, false, 'Aparece quando tiver internet'],
    ['was not sent', null, true, 'Ainda não chegou do celular de Rosana'],
  ])('says that it %s, with its date', (_case, uploadedAt, isReceiving, text) => {
    render(historyWithoutThePhoto(uploadedAt, isReceiving));

    expect(screen.getByText(text)).toBeInTheDocument();
    expect(screen.getByText('01/06/2026 · Rosana')).toBeInTheDocument();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });
});
