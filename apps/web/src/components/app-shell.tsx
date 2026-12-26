import { AddressBook, ChatsCircle, GearSix, Question, Robot, type Icon } from '@phosphor-icons/react';
import { NavLink, Outlet, useMatch } from 'react-router';
import { useSession } from '@/features/auth/require-session';
import { DemoBar } from '@/features/demo/demo-bar';
import { useConversations } from '@/lib/queries';
import { cn } from '@/lib/utils';
import { LogoMark } from './logo';

interface NavItem {
  to: string;
  label: string;
  icon: Icon;
  badge?: number;
}

function useNav(): NavItem[] {
  const { data } = useConversations();
  const waiting = data?.filter((c) => c.handoff && !c.handoff.answered).length ?? 0;
  return [
    { to: '/conversations', label: 'Conversations', icon: ChatsCircle, badge: waiting },
    { to: '/clients', label: 'Clients', icon: AddressBook },
    { to: '/demander', label: 'Demander', icon: Question },
    { to: '/assistant', label: 'Assistant', icon: Robot },
    { to: '/reglages', label: 'Réglages', icon: GearSix },
  ];
}

const Count = ({ n, className }: { n: number; className?: string }) => (
  <span className={cn('grid h-5 min-w-5 place-items-center rounded-full bg-flag-gold px-1.5 text-[11px] font-semibold text-flag-ink', className)}>
    {n}
  </span>
);

/** Rail à gauche sur tablette et ordinateur, barre d'onglets en bas sur téléphone. */
export function AppShell() {
  const nav = useNav();
  const session = useSession().data;
  const chat = useMatch('/conversations/:id');
  const client = useMatch('/clients/:id');
  const inDetail = !!chat || !!client;

  return (
    <div className="flex h-dvh overflow-hidden">
      <nav
        aria-label="Navigation principale"
        className="hidden w-[72px] shrink-0 flex-col gap-1 border-r border-line bg-side px-3 py-4 md:flex xl:w-[232px]"
      >
        <div className="flex items-center gap-2.5 px-1.5 pb-5">
          <LogoMark />
          <div className="hidden min-w-0 leading-tight xl:block">
            <b className="block text-[17px] font-semibold">Kola</b>
            <span className="block truncate text-xs text-fg-3">{session?.organization.name}</span>
          </div>
        </div>
        {nav.map(({ to, label, icon: Icon, badge }) => (
          <NavLink
            key={to}
            to={to}
            title={label}
            className={({ isActive }) =>
              cn(
                'relative flex h-11 items-center gap-3 rounded-control px-3 font-medium transition-colors',
                isActive ? 'bg-accent-soft text-fg' : 'text-fg-2 hover:bg-fg/[.04]',
              )
            }
          >
            {({ isActive }) => (
              <>
                <Icon size={22} weight={isActive ? 'fill' : 'regular'} className={isActive ? 'text-accent' : ''} />
                <span className="hidden xl:inline">{label}</span>
                {!!badge && <Count n={badge} className="absolute top-1 right-1 xl:static xl:ml-auto" />}
              </>
            )}
          </NavLink>
        ))}
      </nav>

      <div className={cn('flex min-w-0 flex-1 flex-col md:pb-0', !inDetail && 'pb-[calc(64px+env(safe-area-inset-bottom))]')}>
        <DemoBar />
        <div className="flex min-h-0 min-w-0 flex-1">
          <Outlet />
        </div>
      </div>

      <nav
        aria-label="Navigation principale"
        className={cn(
          'fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-line bg-panel pb-[env(safe-area-inset-bottom)] md:hidden',
          inDetail && 'hidden',
        )}
      >
        {nav.map(({ to, label, icon: Icon, badge }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              cn('relative flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-medium', isActive ? 'text-accent' : 'text-fg-3')
            }
          >
            {({ isActive }) => (
              <>
                <Icon size={24} weight={isActive ? 'fill' : 'regular'} />
                {label}
                {!!badge && <Count n={badge} className="absolute top-2 left-1/2 ml-2" />}
              </>
            )}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
