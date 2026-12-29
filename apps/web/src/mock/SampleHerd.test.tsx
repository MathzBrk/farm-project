import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useHerd } from '@/herd/herd-context';
import type { HerdOperation } from '@/herd/operations';

import { ANIMAL } from './sample-ids';
import { SampleHerd } from './SampleHerd';

function Reader() {
  const { today, farm, member, animals } = useHerd();
  return <p>{[today, farm.name, member.name, String(animals.length)].join(', ')}</p>;
}

function Recorder({ takenOn }: { readonly takenOn: string }) {
  const { animals, check, record } = useHerd();
  const photo: HerdOperation = {
    type: 'registerPhoto',
    data: { photoId: 'photo', animalId: ANIMAL.morena, takenOn },
  };
  const morena = animals.find(({ id }) => id === ANIMAL.morena);
  return (
    <>
      <p>{`${check([photo]) ?? 'pode'}, ${morena?.cover?.small ?? 'sem foto'}`}</p>
      <button
        type="button"
        onClick={() => {
          void record([photo], new Map([['photo', { full: new Blob(), small: new Blob() }]]));
        }}
      >
        Salvar
      </button>
    </>
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('SampleHerd', () => {
  it('gives the herd of the day of the phone', () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 14, 8) });

    render(
      <SampleHerd>
        <Reader />
      </SampleHerd>,
    );

    expect(screen.getByText('2026-12-14, Fazenda Boa Vista, Rosana, 12')).toBeInTheDocument();
  });

  it('moves to the new day when the phone shows the app again', () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 14, 22) });
    render(
      <SampleHerd>
        <Reader />
      </SampleHerd>,
    );
    vi.setSystemTime(new Date(2026, 11, 15, 7));

    fireEvent(document, new Event('visibilitychange'));

    expect(screen.getByText(/^2026-12-15/)).toBeInTheDocument();
  });

  it('checks without saving', () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 14, 8) });

    render(
      <SampleHerd>
        <Recorder takenOn="2026-12-15" />
      </SampleHerd>,
    );

    expect(screen.getByText('DATE_IN_FUTURE, sem foto')).toBeInTheDocument();
  });

  it('saves with the photo', () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 14, 8) });
    vi.stubGlobal('URL', { ...URL, createObjectURL: () => 'blob:cow' });
    render(
      <SampleHerd>
        <Recorder takenOn="2026-12-14" />
      </SampleHerd>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    expect(screen.getByText('pode, blob:cow')).toBeInTheDocument();
  });

  it('saves nothing when the domain refuses it', () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 14, 8) });
    render(
      <SampleHerd>
        <Recorder takenOn="2026-12-15" />
      </SampleHerd>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    expect(screen.getByText('DATE_IN_FUTURE, sem foto')).toBeInTheDocument();
  });
});

describe('useHerd', () => {
  it('says what is missing when there is no provider', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);

    expect(() => render(<Reader />)).toThrow('useHerd needs a provider above it');
  });
});
