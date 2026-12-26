import { BellRinging, CaretRight, ChatsCircle, Robot, WhatsappLogo } from '@phosphor-icons/react';
import { useState } from 'react';
import { WhatsappDialog } from '@/features/whatsapp/whatsapp-dialog';
import { Link } from 'react-router';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Empty, Skeleton } from '@/components/ui/empty';
import type { ContactView } from '@/lib/api';
import { displayName, listTime } from '@/lib/format';
import { useConversations, useToday, useWhatsapp } from '@/lib/queries';
import { cn } from '@/lib/utils';

export const isWaiting = (c: ContactView) => !!c.handoff && !c.handoff.answered;

function Preview({ c }: { c: ContactView }) {
  const m = c.lastMessage!;
  return (
    <span className="flex min-w-0 flex-1 items-center gap-1 text-sm text-fg-2">
      {m.direction === 'out' &&
        (m.author === 'agent' ? <Robot size={15} className="shrink-0 text-accent" aria-label="Kola" /> : <span className="shrink-0">Vous :</span>)}
      <span className="truncate">{m.body}</span>
    </span>
  );
}

export function ConversationList({ selectedId }: { selectedId?: string }) {
  const { data, isPending } = useConversations();
  const due = useToday().data?.length ?? 0;
  const wa = useWhatsapp().data;
  const [connecting, setConnecting] = useState(false);
  // Tout état autre que « connecté » se voit : un numéro qui se reconnecte sans fin ne doit pas passer pour relié.
  const offline = !!wa && wa.state !== 'connecte';
  const waLabel =
    wa?.state === 'erreur'
      ? 'WhatsApp injoignable'
      : wa?.state === 'reconnexion'
        ? 'WhatsApp se reconnecte'
        : wa?.state === 'deconnecte'
          ? 'WhatsApp délié : reconnectez'
          : 'Connecter WhatsApp';

  return (
    <>
      <header className="px-4 pt-5 pb-3">
        <h1 className="text-2xl font-semibold tracking-tight">Conversations</h1>
      </header>
      {offline && (
        <button
          type="button"
          onClick={() => setConnecting(true)}
          className="mx-4 mb-3 flex h-12 items-center gap-3 rounded-control border border-line px-3.5 text-left transition-colors hover:bg-fg/[.03]"
        >
          <WhatsappLogo size={20} className="text-fg-2" />
          <span className="flex-1 text-[15px] font-medium">{waLabel}</span>
          <CaretRight size={16} className="text-fg-3" />
        </button>
      )}
      <WhatsappDialog open={connecting} onOpenChange={setConnecting} />
      {due > 0 && (
        <Link
          to="/relances"
          className="mx-4 mb-3 flex h-12 items-center gap-3 rounded-control bg-accent-soft px-3.5 transition-colors hover:bg-flag-gold/25"
        >
          <BellRinging size={20} className="text-accent" />
          <span className="flex-1 text-[15px] font-medium">
            {due} relance{due > 1 ? 's' : ''} aujourd’hui
          </span>
          <CaretRight size={16} className="text-fg-3" />
        </Link>
      )}
      <div className="flex-1 overflow-y-auto pb-2">
        {isPending &&
          Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="flex items-center gap-3 px-4 py-3">
              <Skeleton className="size-12 rounded-full" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-1/2" />
                <Skeleton className="h-3.5 w-4/5" />
              </div>
            </div>
          ))}
        {data?.length === 0 && (
          <Empty icon={<ChatsCircle />} title="Aucune conversation">
            Les messages WhatsApp de vos clients arriveront ici.
          </Empty>
        )}
        {data?.map((c) => (
          <Link
            key={c.id}
            to={`/conversations/${c.id}`}
            className={cn(
              'flex items-center gap-3 px-4 py-3 transition-colors hover:bg-fg/[.03]',
              selectedId === c.id && 'bg-accent-soft hover:bg-accent-soft',
            )}
          >
            <Avatar name={displayName(c)} highlight={isWaiting(c)} className="size-12 text-[15px]" />
            <span className="min-w-0 flex-1">
              <span className="flex items-baseline gap-2">
                <b className="flex-1 truncate font-medium">{displayName(c)}</b>
                <span className="shrink-0 text-xs text-fg-3">{listTime(c.lastMessage!.sentAt)}</span>
              </span>
              <span className="mt-0.5 flex items-center gap-2">
                <Preview c={c} />
                {c.source === 'demo' && <Badge tone="muted">Démo</Badge>}
                {isWaiting(c) && <Badge tone="gold">À reprendre</Badge>}
              </span>
            </span>
          </Link>
        ))}
      </div>
    </>
  );
}
