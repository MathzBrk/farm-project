import { Check } from 'lucide-react';
import { Toaster as Sonner } from 'sonner';

/** The short message after something is saved, above the tabs. */
export function Toaster() {
  // On a phone and on a wider screen: over the content, never over the tabs.
  const offset = { bottom: 96, left: 16, right: 16 };
  return (
    <Sonner
      position="bottom-center"
      containerAriaLabel="Avisos"
      offset={offset}
      mobileOffset={offset}
      icons={{
        success: (
          <span className="flex size-5 items-center justify-center rounded-full bg-[#22c55e] text-white">
            <Check aria-hidden className="size-3.5" strokeWidth={3} />
          </span>
        ),
      }}
      toastOptions={{
        unstyled: true,
        classNames: {
          toast:
            'flex w-full items-center gap-2.5 rounded-lg bg-foreground px-4 py-3.5 font-sans text-base font-medium text-background shadow-xl',
        },
      }}
    />
  );
}
