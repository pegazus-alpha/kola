import { ChatCircleDots } from '@phosphor-icons/react';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field, Input, Textarea } from '@/components/ui/input';
import { api } from '@/lib/api';
import { keys, useOrganization } from '@/lib/queries';

export const IS_DEMO = import.meta.env.VITE_DEMO === '1';

/**
 * Bandeau du mode démonstration (activé dans Réglages, ou toujours dans l'aperçu sans serveur) :
 * il dit ce qui est simulé et permet d'écrire comme un client.
 */
export function DemoBar() {
  const demoMode = useOrganization().data?.settings.demoMode;
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const qc = useQueryClient();
  const navigate = useNavigate();
  if (!IS_DEMO && !demoMode) return null;
  return (
    <>
      <div className="flex h-10 shrink-0 items-center gap-3 border-b border-line bg-accent-soft px-4 text-sm">
        <span className="min-w-0 flex-1 truncate text-fg-2">
          {IS_DEMO ? 'Aperçu' : 'Démonstration'}
          <span className="hidden sm:inline">{IS_DEMO ? ' : WhatsApp et IA simulés' : ' : rien ne part sur WhatsApp'}</span>
        </span>
        <Button size="sm" variant="ghost" className="h-8" onClick={() => setOpen(true)}>
          <ChatCircleDots />
          Écrire comme un client
        </Button>
      </div>
      <Dialog
        open={open}
        onOpenChange={setOpen}
        title="Message d’un client"
        description="Il arrive comme sur WhatsApp : Kola met la fiche à jour et répond."
      >
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
            setBusy(true);
            api
              .demoClientMessage({ name: f.name ?? '', phone: f.phone ?? '', body: f.body ?? '' })
              .then((c) => {
                void qc.invalidateQueries({ queryKey: keys.conversations });
                void qc.invalidateQueries();
                setOpen(false);
                void navigate(`/conversations/${c.id}`);
              })
              .catch((err: Error) => toast.error(err.message))
              .finally(() => setBusy(false));
          }}
        >
          <div className="grid grid-cols-2 gap-3">
            <Field label="Nom">
              <Input name="name" defaultValue="M. Ebodé" />
            </Field>
            <Field label="Numéro">
              <Input name="phone" defaultValue="699 88 77 66" inputMode="tel" required />
            </Field>
          </div>
          <Field label="Message">
            <Textarea name="body" rows={3} required autoFocus placeholder="Bonjour, c’est combien le ciment ?" />
          </Field>
          <Button size="lg" className="w-full" disabled={busy}>
            Envoyer à Kola
          </Button>
        </form>
      </Dialog>
    </>
  );
}
