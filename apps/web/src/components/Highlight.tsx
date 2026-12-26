import { highlightParts } from '@/herd/search';

interface HighlightProps {
  readonly text: string;
  readonly query: string;
}

/** A text with the searched words marked. */
export function Highlight({ text, query }: HighlightProps) {
  return highlightParts(text, query).map(({ text: part, isMatch }, index) =>
    isMatch ? (
      <mark key={index} className="rounded-sm bg-[#d7ebd9] font-semibold text-soft-foreground">
        {part}
      </mark>
    ) : (
      part
    ),
  );
}
