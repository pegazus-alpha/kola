import { ChatsCircle } from '@phosphor-icons/react';
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { Empty } from '@/components/ui/empty';
import { Sheet } from '@/components/ui/sheet';
import { ContactPanel } from '@/features/contacts/contact-panel';
import { useIsDesktop, useIsWide } from '@/hooks/use-media';
import { useConversations } from '@/lib/queries';
import { cn } from '@/lib/utils';
import { ChatView } from './chat-view';
import { ConversationList } from './conversation-list';

/** Liste, conversation et fiche : trois volets sur grand écran, deux sur tablette, un sur téléphone. */
export function InboxPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const desktop = useIsDesktop();
  const wide = useIsWide();
  const [profileOpen, setProfileOpen] = useState(false);
  const first = useConversations().data?.[0]?.id;

  // Sur ordinateur, on ouvre directement la conversation la plus récente.
  useEffect(() => {
    if (!id && desktop && first) navigate(`/conversations/${first}`, { replace: true });
  }, [id, desktop, first, navigate]);
  useEffect(() => {
    setProfileOpen(false);
  }, [id]);

  return (
    <>
      <section className={cn('w-full shrink-0 flex-col border-line bg-panel md:flex md:w-[340px] md:border-r lg:w-[360px]', id ? 'hidden' : 'flex')}>
        <ConversationList selectedId={id} />
      </section>
      <main className={cn('min-w-0 flex-1 flex-col bg-bg', id ? 'flex' : 'hidden md:flex')}>
        {id ? (
          <ChatView id={id} profileInline={wide} onOpenProfile={() => setProfileOpen(true)} />
        ) : (
          <Empty icon={<ChatsCircle />} title="Choisissez une conversation">
            Kola répond seul aux questions simples et vous passe la main quand il le faut.
          </Empty>
        )}
      </main>
      {id && wide && (
        <aside className="w-[360px] shrink-0 overflow-y-auto border-l border-line bg-panel">
          <ContactPanel id={id} />
        </aside>
      )}
      {id && !wide && (
        <Sheet open={profileOpen} onOpenChange={setProfileOpen} title="Fiche client">
          <ContactPanel id={id} onBack={() => setProfileOpen(false)} />
        </Sheet>
      )}
    </>
  );
}
