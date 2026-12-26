import { AddressBook, CaretLeft, ChatCircleText, MagnifyingGlass, Plus } from '@phosphor-icons/react';
import { useDeferredValue, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Empty } from '@/components/ui/empty';
import { displayName, money, STAGES } from '@/lib/format';
import { useContacts } from '@/lib/queries';
import { cn } from '@/lib/utils';
import { NewContactDialog } from './contact-dialogs';
import { ContactPanel } from './contact-panel';

export function ClientsPage() {
  const { id } = useParams();
  const { data } = useContacts();
  const [q, setQ] = useState('');
  const query = useDeferredValue(q.trim().toLowerCase());
  const [adding, setAdding] = useState(false);
  const list = useMemo(() => (data ?? []).filter((c) => !query || `${c.name} ${c.company} ${c.phone}`.toLowerCase().includes(query)), [data, query]);

  return (
    <>
      <section className={cn('w-full shrink-0 flex-col border-line bg-panel md:flex md:w-[340px] md:border-r lg:w-[360px]', id ? 'hidden' : 'flex')}>
        <header className="flex items-center px-4 pt-5 pb-3">
          <h1 className="flex-1 text-2xl font-semibold tracking-tight">Clients</h1>
          <Button variant="soft" size="icon-sm" onClick={() => setAdding(true)} aria-label="Ajouter un client">
            <Plus />
          </Button>
        </header>
        <label className="mx-4 mb-3 flex h-11 items-center gap-2 rounded-control bg-fg/[.05] px-3">
          <MagnifyingGlass size={18} className="text-fg-3" />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Rechercher"
            aria-label="Rechercher un client"
            className="flex-1 bg-transparent text-[16px] outline-none placeholder:text-fg-3"
          />
        </label>
        <div className="flex-1 overflow-y-auto pb-2">
          {data?.length === 0 && (
            <Empty icon={<AddressBook />} title="Aucun client">
              Les fiches se créent seules quand un client écrit sur WhatsApp.
            </Empty>
          )}
          {list.map((c) => (
            <Link
              key={c.id}
              to={`/clients/${c.id}`}
              className={cn(
                'flex items-center gap-3 px-4 py-3 transition-colors hover:bg-fg/[.03]',
                id === c.id && 'bg-accent-soft hover:bg-accent-soft',
              )}
            >
              <Avatar name={displayName(c)} />
              <span className="min-w-0 flex-1">
                <b className="block truncate font-medium">{displayName(c)}</b>
                <span className="block truncate text-sm text-fg-3">{[c.company, STAGES[c.stage]].filter(Boolean).join(' · ')}</span>
              </span>
              {c.quoteAmount != null && <span className="shrink-0 font-mono text-sm">{money(c.quoteAmount)}</span>}
            </Link>
          ))}
        </div>
      </section>
      <main className={cn('min-w-0 flex-1 overflow-y-auto bg-panel md:bg-bg', id ? 'block' : 'hidden md:block')}>
        {id ? (
          <div className="mx-auto max-w-lg md:my-6 md:rounded-card md:border md:border-line md:bg-panel">
            <div className="flex items-center gap-2 px-2 pt-2 md:hidden">
              <Button asChild variant="ghost" size="sm">
                <Link to="/clients">
                  <CaretLeft />
                  Clients
                </Link>
              </Button>
            </div>
            <ContactPanel id={id} />
            <div className="px-5 pb-6">
              <Button asChild variant="soft" className="w-full">
                <Link to={`/conversations/${id}`}>
                  <ChatCircleText />
                  Ouvrir la conversation
                </Link>
              </Button>
            </div>
          </div>
        ) : (
          <Empty icon={<AddressBook />} title="Choisissez un client" />
        )}
      </main>
      <NewContactDialog open={adding} onOpenChange={setAdding} />
    </>
  );
}
