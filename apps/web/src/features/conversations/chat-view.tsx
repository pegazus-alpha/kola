import { BellRinging, CaretLeft, Hand, Info, PaperPlaneTilt, Robot, WarningCircle } from '@phosphor-icons/react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/empty';
import { api, type ContactView, type MessageView } from '@/lib/api';
import { dayLabel, displayName, time } from '@/lib/format';
import { refreshContactViews, useContact, useContactAction } from '@/lib/queries';
import { cn } from '@/lib/utils';
import { isWaiting } from './conversation-list';

function Bubble({ m }: { m: MessageView }) {
  const meta = (
    <span className="mt-1 flex items-center justify-end gap-1 text-[11px] text-fg-3">
      {!m.delivered && <WarningCircle size={13} className="text-red-600" aria-label="Non remis" />}
      {time(m.sentAt)}
    </span>
  );
  if (m.direction === 'in') {
    return (
      <div className="max-w-[78%] self-start whitespace-pre-wrap rounded-2xl rounded-tl-md border border-line bg-panel px-3.5 py-2 text-[15px] leading-[21px] shadow-sm dark:bg-raised">
        {m.body}
        {meta}
      </div>
    );
  }
  const agent = m.author === 'agent';
  return (
    <div
      className={cn(
        'max-w-[78%] self-end whitespace-pre-wrap rounded-2xl rounded-tr-md px-3.5 py-2 text-[15px] leading-[21px]',
        agent ? 'border border-bubble-agent-line bg-bubble-agent' : 'bg-fg/[.06] dark:bg-fg/[.09]',
      )}
    >
      <span className={cn('mb-0.5 flex items-center gap-1 text-xs font-semibold', agent ? 'text-accent' : 'text-fg-3')}>
        {agent && <Robot size={14} />}
        {m.author === 'relance' && <BellRinging size={14} />}
        {agent ? 'Kola' : m.author === 'relance' ? 'Relance' : 'Vous'}
      </span>
      {m.body}
      {meta}
    </div>
  );
}

function Composer({ contact }: { contact: ContactView }) {
  const qc = useQueryClient();
  const [draft, setDraft] = useState('');
  const ref = useRef<HTMLTextAreaElement>(null);
  const send = useMutation({
    mutationFn: (body: string) => api.send(contact.id, body),
    onSuccess: (r) => {
      setDraft('');
      refreshContactViews(qc, contact.id);
      if (!r.message.delivered) toast.error('Message gardé, mais WhatsApp n’est pas connecté');
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const release = useContactAction((id) => api.release(id), 'Kola reprend la conversation');
  const takeOver = useContactAction((id) => api.takeOver(id), 'Vous avez la main');

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(140, el.scrollHeight)}px`;
  }, [draft]);

  if (!contact.handoff) {
    return (
      <div className="flex items-center gap-3 rounded-card bg-accent-soft px-4 py-3">
        <Robot size={20} className="shrink-0 text-accent" />
        <span className="flex-1 text-sm">Kola répond à ce client</span>
        <Button size="sm" onClick={() => takeOver.mutate({ id: contact.id, arg: undefined })}>
          <Hand />
          Prendre la main
        </Button>
      </div>
    );
  }
  const submit = () => draft.trim() && send.mutate(draft.trim());
  return (
    <>
      {contact.suggestion && !draft && (
        <button
          type="button"
          onClick={() => setDraft(contact.suggestion!)}
          className="mb-2 w-full truncate rounded-control border border-line px-3 py-2 text-left text-sm transition-colors hover:bg-fg/[.03]"
        >
          <b className="font-semibold text-accent">Relance proposée</b> <span className="text-fg-2">{contact.suggestion}</span>
        </button>
      )}
      <form
        className="flex items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <textarea
          ref={ref}
          rows={1}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              submit();
            }
          }}
          placeholder="Votre message"
          aria-label="Votre message"
          className="min-h-11 flex-1 resize-none rounded-3xl border border-line bg-panel px-4 py-2.5 text-[16px] placeholder:text-fg-3 focus:border-flag-gold focus:ring-2 focus:ring-flag-gold/30 focus:outline-none"
        />
        <Button size="icon" className="rounded-full" aria-label="Envoyer" disabled={send.isPending || !draft.trim()}>
          <PaperPlaneTilt weight="fill" />
        </Button>
      </form>
      <button
        type="button"
        onClick={() => release.mutate({ id: contact.id, arg: undefined })}
        className="mt-2 inline-flex items-center gap-1.5 text-sm text-fg-2 hover:text-fg"
      >
        <Robot size={16} />
        Rendre la main à Kola
      </button>
    </>
  );
}

export function ChatView({ id, onOpenProfile, profileInline }: { id: string; onOpenProfile: () => void; profileInline: boolean }) {
  const { data } = useContact(id);
  const thread = useRef<HTMLDivElement>(null);
  const count = data?.messages.length ?? 0;
  useEffect(() => {
    thread.current?.scrollTo({ top: thread.current.scrollHeight });
  }, [count, id]);

  const c = data?.contact;
  let lastDay = '';
  return (
    <>
      <header className="flex h-16 shrink-0 items-center gap-3 border-b border-line bg-panel px-2 md:px-4">
        <Button asChild variant="ghost" size="icon" className="md:hidden" aria-label="Retour">
          <Link to="/conversations">
            <CaretLeft />
          </Link>
        </Button>
        {c ? (
          <>
            <Avatar name={displayName(c)} highlight={isWaiting(c)} />
            <button type="button" onClick={onOpenProfile} className="min-w-0 flex-1 text-left">
              <b className="block truncate font-medium">{displayName(c)}</b>
              <span className={cn('block text-xs', c.handoff ? 'font-medium text-accent' : 'text-fg-3')}>
                {c.handoff ? 'Vous avez la main' : 'Kola répond'}
              </span>
            </button>
            {!profileInline && (
              <Button variant="ghost" size="icon" onClick={onOpenProfile} aria-label="Fiche client">
                <Info />
              </Button>
            )}
          </>
        ) : (
          <Skeleton className="h-8 w-48" />
        )}
      </header>
      <div ref={thread} className="flex flex-1 flex-col gap-1.5 overflow-y-auto px-3 py-4 md:px-8">
        {data?.messages.map((m) => {
          const day = new Date(m.sentAt).toDateString();
          const sep = day !== lastDay;
          lastDay = day;
          return (
            <div key={m.id} className="contents">
              {sep && <div className="my-2 self-center text-xs text-fg-3">{dayLabel(m.sentAt)}</div>}
              <Bubble m={m} />
            </div>
          );
        })}
      </div>
      <div className="shrink-0 border-t border-line bg-panel px-3 py-3 pb-[max(12px,env(safe-area-inset-bottom))] md:px-8">
        {c && <Composer contact={c} />}
      </div>
    </>
  );
}
