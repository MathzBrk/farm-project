import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from 'cn';
import type { ComponentProps } from 'react';

const badgeVariants = cva(
  'inline-flex min-h-6.5 shrink-0 items-center rounded-full border border-transparent px-2.5 text-xs font-semibold whitespace-nowrap',
  {
    variants: {
      variant: {
        default: 'bg-muted text-foreground',
        outline: 'border-border bg-background text-muted-foreground',
        /** The state on the profile. */
        primary: 'min-h-7 bg-primary px-3 text-sm text-primary-foreground',
        /** The state of an animal that left. */
        left: 'min-h-7 bg-[#4f5b52] px-3 text-sm text-primary-foreground',
      },
    },
    defaultVariants: { variant: 'default' },
  },
);

type BadgeProps = ComponentProps<'span'> & VariantProps<typeof badgeVariants>;

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
