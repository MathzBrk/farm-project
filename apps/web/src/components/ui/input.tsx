import { cn } from 'cn';
import type { ComponentProps } from 'react';

export function Input({ className, ...props }: ComponentProps<'input'>) {
  return (
    <input
      autoComplete="off"
      className={cn(
        'min-h-15.5 w-full min-w-0 rounded-lg border border-input bg-background px-3.5 text-3xl outline-none placeholder:text-muted-foreground focus-visible:border-[#a7c9af] focus-visible:ring-3 focus-visible:ring-[#e3f0e5]',
        className,
      )}
      {...props}
    />
  );
}
