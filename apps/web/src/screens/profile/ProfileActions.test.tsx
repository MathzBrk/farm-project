import type { PullResponse } from '@family-herd/contracts/sync';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { describe, expect, it } from 'vitest';

import { animalViews } from '@/herd/animal-view';
import { HerdContext } from '@/herd/herd-context';
import { sampleHerd } from '@/mock/sample-herd';
import { ANIMAL } from '@/mock/sample-ids';

import { aHerd, NO_PHOTOS } from '../../../test/a-herd';
import { ProfileScreen } from './ProfileScreen';

const TODAY = '2026-12-14';

/** Mimosa, who nurses Pintada, after a change in the sample. */
const mimosaIn = (animals: PullResponse['animals']) => ({
  herd: aHerd({ animals: animalViews({ ...sampleHerd(TODAY), animals }, NO_PHOTOS, TODAY) }),
  address: `/animals/${ANIMAL.mimosa}`,
});

describe('ProfileActions', () => {
  it('offers the weaning of each twin', () => {
    const { animals } = sampleHerd(TODAY);
    const twins = animals
      .filter(({ id }) => id === ANIMAL.pintada)
      .map((calf) => ({ ...calf, id: 'twin', name: 'Lua' }));
    const { herd, address } = mimosaIn([...animals, ...twins]);

    render(
      <HerdContext value={herd}>
        <MemoryRouter initialEntries={[address]}>
          <Routes>
            <Route path="/animals/:animalId" element={<ProfileScreen />} />
          </Routes>
        </MemoryRouter>
      </HerdContext>,
    );

    expect(screen.getByRole('link', { name: 'Pintada desmamou' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Lua desmamou' })).toBeInTheDocument();
  });

  it('offers no weaning on the profile of a mother that left', () => {
    const { animals } = sampleHerd(TODAY);
    const exit = {
      reason: 'died',
      deathCause: null,
      leftOn: TODAY,
      registeredBy: 'rosana',
      registeredAt: '2026-12-14T10:00:00.000Z',
    } as const;
    const { herd, address } = mimosaIn(
      animals.map((animal) => (animal.id === ANIMAL.mimosa ? { ...animal, exit } : animal)),
    );

    render(
      <HerdContext value={herd}>
        <MemoryRouter initialEntries={[address]}>
          <Routes>
            <Route path="/animals/:animalId" element={<ProfileScreen />} />
          </Routes>
        </MemoryRouter>
      </HerdContext>,
    );

    expect(screen.getByText('Morreu em 14/12/2026')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Pintada desmamou' })).not.toBeInTheDocument();
  });
});
