import { CheckCircle, WhatsappLogo } from '@phosphor-icons/react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Segmented } from '@/components/ui/segmented';
import { api, type DriverName } from '@/lib/api';
import { formatPhone } from '@/lib/format';
import { keys, useWhatsapp } from '@/lib/queries';

const STEPS = ['Ouvrez WhatsApp sur le téléphone de l’entreprise', 'Touchez Appareils connectés, puis Connecter un appareil', 'Scannez ce code'];

/** Relier le numéro WhatsApp de l'entreprise en scannant un QR, comme WhatsApp Web. */
export function WhatsappDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { data } = useWhatsapp(open);
  const qc = useQueryClient();
  const [driver, setDriver] = useState<DriverName | null>(null);
  const chosen = driver ?? data?.defaultDriver ?? 'baileys';
  const refresh = (s: unknown) => qc.setQueryData(keys.whatsapp, (old: typeof data) => (old ? { ...old, ...(s as object) } : old));
  const connect = useMutation({ mutationFn: () => api.connectWhatsapp(chosen), onSuccess: refresh, onError: (e: Error) => toast.error(e.message) });
  const disconnect = useMutation({
    mutationFn: api.disconnectWhatsapp,
    onSuccess: (s) => {
      refresh(s);
      toast('WhatsApp déconnecté');
    },
  });
  const state = data?.state ?? 'arrete';

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="WhatsApp"
      description="Kola lit et envoie les messages depuis votre numéro, comme WhatsApp Web."
    >
      {state === 'connecte' ? (
        <div className="space-y-4">
          <div className="flex items-center gap-3 rounded-card bg-accent-soft px-4 py-3">
            <CheckCircle size={24} weight="fill" className="text-accent" />
            <div>
              <b className="block font-medium">Connecté</b>
              <span className="text-sm text-fg-2">{data?.phone ? formatPhone(data.phone) : 'Numéro relié'}</span>
            </div>
          </div>
          <Button variant="danger" className="w-full" onClick={() => disconnect.mutate()} disabled={disconnect.isPending}>
            Déconnecter ce numéro
          </Button>
        </div>
      ) : state === 'qr' && data?.qr ? (
        <div className="space-y-4">
          <img src={data.qr} alt="Code QR de connexion WhatsApp" className="mx-auto size-64 rounded-card border border-line bg-white p-2" />
          <ol className="space-y-2 text-sm text-fg-2">
            {STEPS.map((s, i) => (
              <li key={s} className="flex gap-3">
                <span className="grid size-6 shrink-0 place-items-center rounded-full bg-fg/[.06] text-xs font-semibold text-fg">{i + 1}</span>
                {s}
              </li>
            ))}
          </ol>
        </div>
      ) : state === 'connexion' || state === 'reconnexion' || connect.isPending ? (
        <p className="py-10 text-center text-sm text-fg-2">Connexion à WhatsApp…</p>
      ) : (
        <div className="space-y-4">
          <div>
            <span className="mb-1.5 block text-sm font-medium text-fg-2">Bibliothèque</span>
            <Segmented
              value={chosen}
              onChange={setDriver}
              options={[
                { value: 'baileys', label: 'Baileys' },
                { value: 'wwebjs', label: 'whatsapp-web.js' },
              ]}
            />
            <p className="mt-1.5 text-xs text-fg-3">
              {chosen === 'baileys'
                ? 'Léger et rapide, sans navigateur. Recommandé.'
                : 'Pilote un vrai WhatsApp Web. Demande Chromium sur le serveur.'}
            </p>
          </div>
          {state === 'deconnecte' && <p className="text-sm text-fg-2">Le numéro a été délié. Reconnectez-le en scannant un nouveau code.</p>}
          <Button size="lg" className="w-full" onClick={() => connect.mutate()}>
            <WhatsappLogo weight="fill" />
            Afficher le code QR
          </Button>
        </div>
      )}
    </Dialog>
  );
}
