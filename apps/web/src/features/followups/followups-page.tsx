import { BellRinging, CaretLeft, PaperPlaneTilt } from '@phosphor-icons/react';
import { useState } from 'react';
import { Link } from 'react-router';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Empty } from '@/components/ui/empty';
import type { ContactView } from '@/lib/api';
import { displayName } from '@/lib/format';
import { useToday } from '@/lib/queries';
import { FollowUpDialog } from './follow-up-dialog';

/** Relances du jour : qui, pourquoi, et un bouton pour envoyer le message proposé. */
export function FollowUpsPage() {
  const { data } = useToday();
  const [preview, setPreview] = useState<ContactView | null>(null);
  return (
    <main className="flex min-w-0 flex-1 flex-col bg-panel">
      <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col">
        <header className="flex items-center gap-1 px-2 pt-4 pb-2 md:px-4">
          <Button asChild variant="ghost" size="icon" aria-label="Retour aux conversations">
            <Link to="/conversations">
              <CaretLeft />
            </Link>
          </Button>
          <h1 className="text-2xl font-semibold tracking-tight">Relances</h1>
        </header>
        <p className="px-4 pb-3 text-sm text-fg-2 md:px-6">Kola propose un message pour chacun. Relisez-le, puis envoyez.</p>
        {data?.length === 0 && <Empty icon={<BellRinging />} title="Aucune relance aujourd’hui" />}
        <ul>
          {data?.map((c) => (
            <li key={c.id} className="flex items-center gap-3 border-t border-line px-4 py-3 md:px-6">
              <Avatar name={displayName(c)} />
              <Link to={`/conversations/${c.id}`} className="min-w-0 flex-1">
                <b className="block truncate font-medium">{displayName(c)}</b>
                <span className="block truncate text-sm text-fg-3">{c.wake?.reason}</span>
              </Link>
              <Button size="sm" onClick={() => setPreview(c)}>
                <PaperPlaneTilt />
                Relancer
              </Button>
            </li>
          ))}
        </ul>
      </div>
      <FollowUpDialog contact={preview} onOpenChange={(o) => !o && setPreview(null)} />
    </main>
  );
}
