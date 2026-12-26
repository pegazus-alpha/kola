import { AddressBook, ArrowCounterClockwise, ChatCircle, PaperPlaneTilt, PaperPlaneRight, Robot } from '@phosphor-icons/react';
import { OWNER_EXAMPLES, type OwnerAnswer, type WeeklyReport } from '@kola/core';
import { useMutation } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { FollowUpDialog } from '@/features/followups/follow-up-dialog';
import { api, type ContactView } from '@/lib/api';
import { money } from '@/lib/format';
import { useContacts, useOrganization } from '@/lib/queries';
import { cn } from '@/lib/utils';

type Turn = { question: string; answer?: OwnerAnswer; error?: string };

function Report({ r }: { r: WeeklyReport }) {
  const figures: [string, string][] = [
    ['Messages reçus', String(r.received)],
    ['Réponses de Kola', String(r.autoReplies)],
    ['Nouveaux clients', String(r.newClients)],
    ['Devis envoyés', r.quotes ? `${r.quotes} · ${money(r.quotesAmount)}` : '0'],
    ['Paiements reçus', r.paid ? money(r.paidAmount) : '0'],
    ['Relances envoyées', String(r.followUps)],
    ['Clients qui attendent', String(r.handoffs)],
    ['Relances du jour', String(r.dueToday)],
  ];
  const day = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
  return (
    <div className="mt-3">
      <p className="pb-2 text-xs text-fg-3">
        Du {day(r.from)} au {day(r.to)}
      </p>
      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-control border border-line bg-line">
        {figures.map(([label, value]) => (
          <div key={label} className="bg-panel px-3 py-2.5 dark:bg-raised">
            <dt className="text-xs text-fg-3">{label}</dt>
            <dd className="text-[15px] font-medium tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function Answer({ a, onFollowUp }: { a: OwnerAnswer; onFollowUp: (id: string) => void }) {
  return (
    <div className="w-full max-w-xl self-start rounded-2xl rounded-tl-md border border-line bg-panel px-4 py-3 dark:bg-raised">
      <span className="mb-1 flex items-center gap-1 text-xs font-semibold text-accent">
        <Robot size={14} />
        Kola
      </span>
      <p className="text-[15px] leading-[22px] whitespace-pre-wrap">{a.text}</p>
      {a.report && <Report r={a.report} />}
      {a.items.length > 0 && (
        <ul className="-mx-4 mt-3 divide-y divide-line border-t border-line">
          {a.items.map((it) => (
            <li key={it.contactId} className="px-4 py-3">
              <b className="block font-medium">{it.name}</b>
              <span className="block text-sm text-fg-2">{it.detail}</span>
              <div className="mt-2 grid grid-cols-3 gap-2 sm:flex [&_a]:px-2 [&_button]:px-2 sm:[&_a]:px-3 sm:[&_button]:px-3 [&_svg]:max-sm:hidden">
                <Button asChild size="sm" variant="soft">
                  <Link to={`/conversations/${it.contactId}`}>
                    <ChatCircle />
                    Conversation
                  </Link>
                </Button>
                <Button asChild size="sm" variant="soft">
                  <Link to={`/clients/${it.contactId}`}>
                    <AddressBook />
                    Fiche
                  </Link>
                </Button>
                {it.followUp && (
                  <Button size="sm" variant="soft" onClick={() => onFollowUp(it.contactId)}>
                    <PaperPlaneRight className="text-accent" />
                    Relance
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Le propriétaire pose ses questions à Kola ; chaque client cité s'ouvre en un clic. */
export function AskPage() {
  const org = useOrganization().data;
  const contacts = useContacts().data ?? [];
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, setDraft] = useState('');
  const [preview, setPreview] = useState<ContactView | null>(null);
  const last = useRef<HTMLDivElement>(null);
  const ask = useMutation({
    mutationFn: api.askOwner,
    onSuccess: (answer) => setTurns((t) => t.map((x, i) => (i === t.length - 1 ? { ...x, answer } : x))),
    onError: (e: Error) => setTurns((t) => t.map((x, i) => (i === t.length - 1 ? { ...x, error: e.message } : x))),
  });
  // La dernière question reste en haut de l'écran : on lit la réponse depuis son début.
  useEffect(() => {
    last.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }, [turns]);

  const send = (text: string) => {
    const q = text.trim();
    if (!q || ask.isPending) return;
    setTurns((t) => [...t, { question: q }]);
    setDraft('');
    ask.mutate(q);
  };

  return (
    <main className="flex min-w-0 flex-1 flex-col bg-bg">
      <header className="flex h-16 shrink-0 items-center gap-2 border-b border-line bg-panel px-4 md:px-6">
        <h1 className="flex-1 text-2xl font-semibold tracking-tight">Demander</h1>
        {turns.length > 0 && (
          <Button variant="ghost" size="sm" onClick={() => setTurns([])}>
            <ArrowCounterClockwise />
            Effacer
          </Button>
        )}
      </header>

      <div className="flex flex-1 flex-col overflow-y-auto">
        <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-3 px-4 py-5 md:px-6">
          {turns.length === 0 && (
            <div className="m-auto max-w-sm text-center">
              <span className="mx-auto mb-4 grid size-14 place-items-center rounded-2xl bg-accent-soft text-accent">
                <Robot size={28} />
              </span>
              <p className="font-medium">Que voulez-vous savoir ?</p>
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                {OWNER_EXAMPLES.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => send(q)}
                    className="h-9 rounded-full border border-line bg-panel px-3 text-sm transition-colors hover:bg-fg/[.04] dark:bg-raised"
                  >
                    {q}
                  </button>
                ))}
              </div>
              {org?.ownerPhone && (
                <p className="mt-5 text-xs text-fg-3">Vous pouvez aussi écrire ces questions à Kola sur WhatsApp, depuis votre numéro.</p>
              )}
            </div>
          )}
          {turns.map((t, i) => (
            <div key={i} ref={i === turns.length - 1 ? last : undefined} className="flex scroll-mt-4 flex-col gap-3">
              <div className="max-w-[80%] self-end rounded-2xl rounded-tr-md border border-bubble-agent-line bg-bubble-agent px-3.5 py-2 text-[15px]">
                {t.question}
              </div>
              {t.answer && <Answer a={t.answer} onFollowUp={(id) => setPreview(contacts.find((c) => c.id === id) ?? null)} />}
              {t.error && <p className="self-start text-sm text-red-700 dark:text-red-400">{t.error}</p>}
            </div>
          ))}
          {ask.isPending && (
            <div className="self-start rounded-2xl rounded-tl-md border border-line bg-panel px-4 py-3 dark:bg-raised" aria-label="Kola cherche">
              <span className="flex gap-1">
                {[0, 1, 2].map((d) => (
                  <span key={d} className="size-1.5 animate-pulse rounded-full bg-accent" style={{ animationDelay: `${d * 150}ms` }} />
                ))}
              </span>
            </div>
          )}
        </div>
      </div>

      <form
        className="shrink-0 border-t border-line bg-panel px-4 py-3"
        onSubmit={(e) => {
          e.preventDefault();
          send(draft);
        }}
      >
        <div className="mx-auto flex max-w-2xl items-center gap-2">
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Posez une question à Kola"
            aria-label="Question"
            className={cn(
              'h-11 min-w-0 flex-1 rounded-full border border-line bg-panel px-4 text-[16px] placeholder:text-fg-3 focus:border-flag-gold focus:ring-2 focus:ring-flag-gold/30 focus:outline-none dark:bg-raised',
            )}
          />
          <Button size="icon" className="rounded-full" aria-label="Envoyer" disabled={!draft.trim() || ask.isPending}>
            <PaperPlaneTilt weight="fill" />
          </Button>
        </div>
      </form>
      <FollowUpDialog contact={preview} onOpenChange={(o) => !o && setPreview(null)} />
    </main>
  );
}
