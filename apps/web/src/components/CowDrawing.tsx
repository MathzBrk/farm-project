import type { ComponentProps } from 'react';

/** The drawing in the place of a photo that nobody has taken yet. */
export function CowDrawing(props: ComponentProps<'svg'>) {
  return (
    <svg viewBox="0 0 320 320" preserveAspectRatio="xMidYMid slice" {...props}>
      <rect x="-320" width="960" height="320" fill="#e6f0e2" />
      <g fill="#9eb89d">
        <ellipse cx="90" cy="100" rx="35" ry="17" />
        <ellipse cx="230" cy="100" rx="35" ry="17" />
        <rect x="105" y="66" width="111" height="160" rx="46" />
      </g>
      <ellipse cx="160" cy="215" rx="47" ry="34" fill="#b9ccb6" />
    </svg>
  );
}
