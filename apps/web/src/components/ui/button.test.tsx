import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { Button } from './button';

/** Heights in the design's 4 px steps: `min-h-12` is 48 px. */
function heightInPixels(element: HTMLElement): number {
  const heights = [...element.className.matchAll(/(?:^|\s)(?:min-h|size)-([\d.]+)(?=\s|$)/g)];
  return Number(heights.at(-1)?.[1] ?? 0) * 4;
}

describe('Button', () => {
  it.each(['default', 'lg', 'text', 'icon'] as const)('is at least 48 px high as %s', (size) => {
    render(<Button size={size}>Salvar</Button>);

    const button = screen.getByRole('button', { name: 'Salvar' });
    expect(heightInPixels(button)).toBeGreaterThanOrEqual(48);
  });

  it('does not submit a form unless asked', () => {
    render(<Button>Salvar</Button>);

    expect(screen.getByRole('button')).toHaveAttribute('type', 'button');
  });

  it('gives its look to a link', () => {
    render(
      <Button asChild>
        <a href="/animals">Animais</a>
      </Button>,
    );

    expect(screen.getByRole('link', { name: 'Animais' })).toHaveClass('min-h-13.5');
  });

  it('keeps the size of the text next to its color', () => {
    render(<Button className="text-foreground">Salvar</Button>);

    expect(screen.getByRole('button')).toHaveClass('text-lg', 'text-foreground');
  });
});
