import type { ReactNode } from 'react';

export function Empty({ icon, title, children }: { icon: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="m-auto max-w-sm px-8 py-12 text-center">
      <span className="mx-auto mb-4 grid size-14 place-items-center rounded-2xl bg-accent-soft text-accent [&_svg]:size-7">{icon}</span>
      <p className="font-medium">{title}</p>
      {children && <p className="mt-1 text-sm text-fg-3">{children}</p>}
    </div>
  );
}

export function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`animate-pulse rounded-md bg-fg/[.06] ${className}`} />;
}
