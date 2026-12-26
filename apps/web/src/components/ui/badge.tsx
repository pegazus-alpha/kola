import { cn } from '@/lib/utils';

export function Badge({ tone = 'muted', className, children }: { tone?: 'gold' | 'muted'; className?: string; children: React.ReactNode }) {
  return (
    <span
      className={cn(
        'inline-flex h-6 items-center gap-1 whitespace-nowrap rounded-md px-2 text-xs font-medium',
        tone === 'gold' ? 'bg-accent-soft text-accent' : 'bg-fg/[.06] text-fg-2',
        className,
      )}
    >
      {children}
    </span>
  );
}
