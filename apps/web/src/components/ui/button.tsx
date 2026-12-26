import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from 'cn';
import { Slot } from 'radix-ui';
import type { ComponentProps } from 'react';

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 rounded-lg border border-transparent px-3 py-1.5 text-center text-lg leading-tight font-semibold outline-none select-none focus-visible:ring-3 focus-visible:ring-ring/50 active:opacity-80 disabled:pointer-events-none disabled:bg-border disabled:text-muted-foreground [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-5",
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground',
        outline: 'border-border bg-background shadow-xs',
        ghost: 'bg-transparent text-soft-foreground',
        destructive:
          'border-destructive-border bg-destructive text-destructive-foreground focus-visible:ring-destructive-foreground/30',
      },
      size: {
        default: 'min-h-13.5',
        /** The main button of a form. */
        lg: 'min-h-14 text-xl',
        /** Text only, such as "Voltar" at the top of a screen. */
        text: 'min-h-12 px-0 py-0',
        icon: 'size-13 rounded-full p-0',
      },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  },
);

type ButtonProps = ComponentProps<'button'> &
  VariantProps<typeof buttonVariants> & { asChild?: boolean };

export function Button({ className, variant, size, asChild = false, ...props }: ButtonProps) {
  const Element = asChild ? Slot.Root : 'button';
  return (
    <Element
      {...(asChild ? {} : { type: 'button' })}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  );
}
