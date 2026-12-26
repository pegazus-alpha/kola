import { cn } from '@/lib/utils';

/** Choix exclusif compact (thème, opérateur…). */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  className,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string; icon?: React.ReactNode }[];
  className?: string;
}) {
  return (
    <div role="radiogroup" className={cn('flex gap-1 rounded-control bg-fg/[.05] p-1', className)}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            'flex h-9 flex-1 items-center justify-center gap-2 rounded-lg text-sm font-medium transition-colors [&_svg]:size-[18px]',
            value === o.value ? 'bg-panel text-fg shadow-sm dark:bg-raised' : 'text-fg-3 hover:text-fg-2',
          )}
        >
          {o.icon}
          {o.label}
        </button>
      ))}
    </div>
  );
}
