import { PaperPlaneTilt } from '@phosphor-icons/react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/input';
import { api, type ContactView } from '@/lib/api';
import { displayName } from '@/lib/format';
import { useContactAction } from '@/lib/queries';

/** Aperçu de la relance proposée : on peut la retoucher avant de l'envoyer. */
export function FollowUpDialog({ contact, onOpenChange }: { contact: ContactView | null; onOpenChange: (o: boolean) => void }) {
  const send = useContactAction((id, body: string) => api.followUp(id, body));
  return (
    <Dialog
      open={!!contact}
      onOpenChange={onOpenChange}
      title={contact ? `Relancer ${displayName(contact)}` : 'Relance'}
      description={contact?.wake?.reason}
    >
      {contact && (
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            const body = String(new FormData(e.currentTarget).get('body')).trim();
            if (!body) return;
            send.mutate(
              { id: contact.id, arg: body },
              {
                onSuccess: (r) => {
                  // « Envoyée » seulement si WhatsApp a vraiment pris le message.
                  if (r.message.delivered) toast(`Relance envoyée à ${displayName(contact)}`);
                  else toast.error('Relance gardée dans la conversation, mais pas envoyée : WhatsApp n’est pas connecté');
                  onOpenChange(false);
                },
              },
            );
          }}
        >
          <Textarea name="body" rows={6} defaultValue={contact.suggestion ?? ''} aria-label="Message de relance" className="leading-6" />
          <Button size="lg" className="w-full" disabled={send.isPending}>
            <PaperPlaneTilt weight="fill" />
            Envoyer sur WhatsApp
          </Button>
        </form>
      )}
    </Dialog>
  );
}
