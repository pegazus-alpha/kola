import { cva, type VariantProps } from 'class-variance-authority';
import { Slot } from 'radix-ui';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

export const buttonVariants = cva(
  'inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-control text-[15px] font-semibold transition-[background-color,color,transform] duration-150 ease-out active:scale-[.98] disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-[18px] [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        primary: 'bg-flag-gold text-flag-ink hover:bg-flag-yellow',
        soft: 'bg-fg/[.06] text-fg hover:bg-fg/[.1]',
        ghost: 'text-fg-2 hover:bg-fg/[.06] hover:text-fg',
        danger: 'text-red-700 hover:bg-red-600/10 dark:text-red-400',
      },
      size: {
        md: 'h-10 px-4',
        sm: 'h-9 px-3 text-sm',
        lg: 'h-12 px-5',
        icon: 'size-10 [&_svg]:size-[22px]',
        'icon-sm': 'size-9',
      },
    },
    defaultVariants: { variant: 'primary', size: 'md' },
  },
);

export function Button({
  className,
  variant,
  size,
  asChild,
  ...props
}: ComponentProps<'button'> & VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : 'button';
  return <Comp className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}
