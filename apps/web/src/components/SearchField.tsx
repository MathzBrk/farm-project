import { cn } from 'cn';
import { Search } from 'lucide-react';

interface SearchFieldProps {
  readonly label: string;
  readonly placeholder: string;
  readonly value: string;
  readonly onChange: (value: string) => void;
}

export function SearchField({ label, placeholder, value, onChange }: SearchFieldProps) {
  return (
    <label
      className={cn(
        'flex min-h-13 items-center gap-2.5 rounded-lg border px-3.5 text-muted-foreground shadow-xs',
        'focus-within:border-[#a7c9af] focus-within:ring-3 focus-within:ring-[#e3f0e5]',
      )}
    >
      <Search aria-hidden className="size-5 shrink-0" />
      <input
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
  );
}
