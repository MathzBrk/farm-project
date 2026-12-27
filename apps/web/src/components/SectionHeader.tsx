interface SectionHeaderProps {
  readonly title: string;
  /** A short summary on the right, such as "2 crias". */
  readonly summary: string;
}

export function SectionHeader({ title, summary }: SectionHeaderProps) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-3 pb-0.5">
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="text-sm text-muted-foreground">{summary}</p>
    </div>
  );
}
