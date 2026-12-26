import { ArrowCounterClockwise, BookOpenText, Hand, PaperPlaneTilt, Robot, User } from '@phosphor-icons/react';
import { useMutation } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { api, type AssistantReply, type ChatTurn } from '@/lib/api';
import { useOrganization } from '@/lib/queries';
import { cn } from '@/lib/utils';

type Turn = ChatTurn & { meta?: Pick<AssistantReply, 'sources' | 'handoff'> };

const EXAMPLES = ['Bonjour, c’est combien ?', 'Vous livrez où ?', 'Quels sont vos horaires ?', 'Faites-moi une réduction'];

/** Discussion de test : on écrit comme un client et on voit ce que Kola répondrait, et d'après quoi. */
export function TestChat({ ready, onConfigure }: { ready: boolean; onConfigure: () => void }) {
  const owner = useOrganization().data?.ownerName || 'vous';
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, setDraft] = useState('');
  const end = useRef<HTMLDivElement>(null);
  const ask = useMutation({
    mutationFn: (history: Turn[]) => api.chat(history.map(({ role, content }) => ({ role, content }))),
    onSuccess: (r) => setTurns((t) => [...t, { role: 'assistant', content: r.text, meta: { sources: r.sources, handoff: r.handoff } }]),
  });
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' });
  }, [turns.length, ask.isPending]);

  const send = (text: string) => {
    const t = text.trim();
    if (!t || ask.isPending) return;
    const history: Turn[] = [...turns, { role: 'user', content: t }];
    setTurns(history);
    setDraft('');
    ask.mutate(history);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className={cn('h-14 shrink-0 items-center gap-2 border-b border-line px-4 lg:flex', turns.length ? 'flex' : 'hidden')}>
        <h2 className="hidden flex-1 font-medium lg:block">Tester l’assistant</h2>
        <span className="flex-1 lg:hidden" />
        {turns.length > 0 && (
          <Button variant="ghost" size="sm" onClick={() => setTurns([])}>
            <ArrowCounterClockwise />
            Recommencer
          </Button>
        )}
      </header>

      <div className="flex flex-1 flex-col gap-2 overflow-y-auto px-4 py-4 md:px-8">
        {turns.length === 0 && (
          <div className="m-auto max-w-sm text-center">
            <span className="mx-auto mb-4 grid size-14 place-items-center rounded-2xl bg-accent-soft text-accent">
              <Robot size={28} />
            </span>
            <p className="font-medium">Écrivez comme un client</p>
            <p className="mt-1 text-sm text-fg-3">Kola répond avec ce qu’il a appris. Vous voyez d’où vient chaque réponse.</p>
            {ready ? (
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                {EXAMPLES.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => send(q)}
                    className="h-9 rounded-full border border-line px-3 text-sm transition-colors hover:bg-fg/[.04]"
                  >
                    {q}
                  </button>
                ))}
              </div>
            ) : (
              <Button className="mt-5" onClick={onConfigure}>
                Choisir un modèle d’IA
              </Button>
            )}
          </div>
        )}
        {turns.map((t, i) =>
          t.role === 'user' ? (
            <div key={i} className="flex max-w-[80%] items-start gap-2 self-start">
              <User size={16} className="mt-3 shrink-0 text-fg-3" aria-label="Client" />
              <div className="whitespace-pre-wrap rounded-2xl rounded-tl-md border border-line bg-panel px-3.5 py-2 text-[15px] leading-[21px] dark:bg-raised">
                {t.content}
              </div>
            </div>
          ) : (
            <div key={i} className="flex max-w-[80%] flex-col items-end gap-1 self-end">
              <div className="whitespace-pre-wrap rounded-2xl rounded-tr-md border border-bubble-agent-line bg-bubble-agent px-3.5 py-2 text-[15px] leading-[21px]">
                <span className="mb-0.5 flex items-center gap-1 text-xs font-semibold text-accent">
                  <Robot size={14} />
                  Kola
                </span>
                {t.content}
              </div>
              {t.meta?.handoff && (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-accent">
                  <Hand size={14} />
                  Passerait la main à {owner}
                </span>
              )}
              {!!t.meta?.sources.length && (
                <span className="inline-flex items-center gap-1 text-xs text-fg-3">
                  <BookOpenText size={14} />
                  D’après : {t.meta.sources.join(', ')}
                </span>
              )}
            </div>
          ),
        )}
        {ask.isPending && (
          <div className="self-end rounded-2xl rounded-tr-md border border-bubble-agent-line bg-bubble-agent px-4 py-3" aria-label="Kola écrit">
            <span className="flex gap-1">
              {[0, 1, 2].map((d) => (
                <span key={d} className="size-1.5 animate-bounce rounded-full bg-accent" style={{ animationDelay: `${d * 120}ms` }} />
              ))}
            </span>
          </div>
        )}
        {ask.error && <p className="self-center text-sm text-red-700 dark:text-red-400">{ask.error.message}</p>}
        <div ref={end} />
      </div>

      <form
        className={cn('flex shrink-0 items-end gap-2 border-t border-line bg-panel px-4 py-3 md:px-8', !ready && 'pointer-events-none opacity-50')}
        onSubmit={(e) => {
          e.preventDefault();
          send(draft);
        }}
      >
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Message d’un client"
          aria-label="Message d’un client"
          disabled={!ready}
          className="h-11 min-w-0 flex-1 rounded-full border border-line bg-panel px-4 text-[16px] placeholder:text-fg-3 focus:border-flag-gold focus:ring-2 focus:ring-flag-gold/30 focus:outline-none dark:bg-raised"
        />
        <Button size="icon" className="rounded-full" aria-label="Envoyer" disabled={!draft.trim() || ask.isPending}>
          <PaperPlaneTilt weight="fill" />
        </Button>
      </form>
    </div>
  );
}
