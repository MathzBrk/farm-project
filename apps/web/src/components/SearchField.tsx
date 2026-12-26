import { Search, X } from 'lucide-react';
import { useEffect, useRef } from 'react';

interface SearchFieldProps {
  readonly label: string;
  readonly placeholder: string;
  readonly value: string;
  readonly onChange: (value: string) => void;
  /** For a screen that is only a search. */
  readonly focusOnOpen?: boolean;
}

export function SearchField(props: SearchFieldProps) {
  const { label, placeholder, value, onChange, focusOnOpen = false } = props;
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (focusOnOpen) input.current?.focus();
  }, [focusOnOpen]);

  return (
    <div className="flex min-h-13 items-center rounded-lg border shadow-xs focus-within:border-[#a7c9af] focus-within:ring-3 focus-within:ring-[#e3f0e5]">
      <label className="flex min-w-0 flex-1 items-center gap-2.5 self-stretch pl-3.5 text-muted-foreground">
        <Search aria-hidden className="size-5 shrink-0" />
        <input
          ref={input}
          type="text"
          enterKeyHint="search"
          autoComplete="off"
          aria-label={label}
          placeholder={placeholder}
          value={value}
          onChange={(event) => {
            onChange(event.target.value);
          }}
          className="min-w-0 flex-1 self-stretch bg-transparent text-lg text-foreground outline-none placeholder:text-muted-foreground"
        />
      </label>
      {value !== '' && (
        <button
          type="button"
          aria-label="Limpar"
          onClick={() => {
            onChange('');
            input.current?.focus();
          }}
          className="flex size-12 shrink-0 items-center justify-center rounded-full text-muted-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <span className="flex size-9 items-center justify-center rounded-full bg-muted">
            <X aria-hidden className="size-4" />
          </span>
        </button>
      )}
    </div>
  );
}
