import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { type Herd, HerdContext } from '@/herd/herd-context';

import { aHerd } from '../../test/a-herd';
import { AnimalPhoto } from './AnimalPhoto';

const photoOn = (readPhoto: Herd['readPhoto'], photoId = 'photo') => (
  <HerdContext value={aHerd({ readPhoto })}>
    <AnimalPhoto
      photo={{ photoId, small: `blob:small-${photoId}` }}
      alt="Mimosa"
      className="h-52"
    />
  </HerdContext>
);

afterEach(() => {
  vi.restoreAllMocks();
});

describe('AnimalPhoto', () => {
  it('shows the small image while the file is read', () => {
    render(photoOn(() => new Promise(() => undefined)));

    expect(screen.getByRole('img')).toHaveAttribute('src', 'blob:small-photo');
  });

  it('changes to the file in the same space', async () => {
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:file');

    render(photoOn(() => Promise.resolve(new Blob(['cow']))));

    await waitFor(() => {
      expect(screen.getByRole('img')).toHaveAttribute('src', 'blob:file');
    });
    expect(screen.getByRole('img')).toHaveClass('h-52');
  });

  it('keeps the small image when the file is not here', async () => {
    const read = Promise.resolve(null);
    render(photoOn(() => read));

    await read;

    expect(screen.getByRole('img')).toHaveAttribute('src', 'blob:small-photo');
  });

  it('never shows the file of the photo before', async () => {
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:file');
    const readPhoto: Herd['readPhoto'] = (photoId) =>
      photoId === 'first' ? Promise.resolve(new Blob(['cow'])) : new Promise(() => undefined);
    const { rerender } = render(photoOn(readPhoto, 'first'));
    await waitFor(() => {
      expect(screen.getByRole('img')).toHaveAttribute('src', 'blob:file');
    });

    rerender(photoOn(readPhoto, 'second'));

    expect(screen.getByRole('img')).toHaveAttribute('src', 'blob:small-second');
  });

  it('releases the memory of the file when it leaves the screen', async () => {
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:file');
    const release = vi.spyOn(URL, 'revokeObjectURL');
    const { unmount } = render(photoOn(() => Promise.resolve(new Blob(['cow']))));
    await waitFor(() => {
      expect(screen.getByRole('img')).toHaveAttribute('src', 'blob:file');
    });

    unmount();

    expect(release).toHaveBeenCalledExactlyOnceWith('blob:file');
  });
});
