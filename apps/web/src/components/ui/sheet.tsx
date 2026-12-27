import { Dialog as SheetPrimitive } from 'radix-ui';
import type { ReactNode } from 'react';

export const Sheet = SheetPrimitive.Root;
export const SheetTrigger = SheetPrimitive.Trigger;
export const SheetClose = SheetPrimitive.Close;

interface SheetContentProps {
  readonly title: string;
  /** Beside the title. */
  readonly action?: ReactNode;
  readonly children: ReactNode;
}

/** A panel that comes from the bottom, close to the thumb. */
export function SheetContent({ title, action, children }: SheetContentProps) {
  return (
    <SheetPrimitive.Portal>
      <SheetPrimitive.Overlay className="fixed inset-0 z-20 bg-black/45" />
      <SheetPrimitive.Content
        aria-describedby={undefined}
        className="fixed inset-x-0 bottom-0 z-20 mx-auto flex max-h-[85dvh] max-w-lg flex-col gap-3.5 overflow-y-auto rounded-t-3xl bg-background px-5 pt-3 pb-6 outline-none"
      >
        <span aria-hidden className="h-1 w-10 shrink-0 self-center rounded-full bg-border" />
        <div className="flex items-center justify-between gap-3">
          <SheetPrimitive.Title className="text-5xl font-bold">{title}</SheetPrimitive.Title>
          {action}
        </div>
        {children}
      </SheetPrimitive.Content>
    </SheetPrimitive.Portal>
  );
}
