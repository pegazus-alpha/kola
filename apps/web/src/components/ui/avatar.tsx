import { initials } from '@/lib/format';
import { cn } from '@/lib/utils';

export function Avatar({ name, highlight, className }: { name: string; highlight?: boolean; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        'grid size-10 shrink-0 place-items-center rounded-full text-sm font-semibold',
        highlight ? 'bg-flag-gold text-flag-ink' : 'bg-fg/[.07] text-fg-2',
        className,
      )}
    >
      {initials(name)}
    </span>
  );
}
