import { ArrowClockwise, CheckCircle, DeviceMobile, WarningCircle, WhatsappLogo } from '@phosphor-icons/react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { api, type WhatsAppStatus } from '@/lib/api';
import { formatPhone } from '@/lib/format';
import { keys, useWhatsapp } from '@/lib/queries';

const BEFORE = [
  'Le téléphone de l’entreprise, avec WhatsApp ou WhatsApp Business',
  'Une connexion internet sur ce téléphone, le temps du scan',
  'Rien à installer : Kola se relie comme WhatsApp Web',
];
const STEPS = ['Ouvrez WhatsApp sur le téléphone de l’entreprise', 'Touchez Appareils connectés, puis Connecter un appareil', 'Scannez ce code'];

function Steps({ items, numbered }: { items: string[]; numbered?: boolean }) {
  return (
    <ol className="space-y-2 text-sm text-fg-2">
      {items.map((s, i) => (
        <li key={s} className="flex gap-3">
          <span className="grid size-6 shrink-0 place-items-center rounded-full bg-fg/[.06] text-xs font-semibold text-fg">
            {numbered ? i + 1 : <CheckCircle size={14} />}
          </span>
          {s}
        </li>
      ))}
    </ol>
  );
}

/** Relier le numéro WhatsApp de l'entreprise en scannant un QR. Le choix de la bibliothèque revient à l'administrateur. */
export function WhatsappDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { data } = useWhatsapp(open);
  const qc = useQueryClient();
  const refresh = (s: WhatsAppStatus) => qc.setQueryData(keys.whatsapp, s);
  const connect = useMutation({ mutationFn: api.connectWhatsapp, onSuccess: refresh, onError: (e: Error) => toast.error(e.message) });
  const scan = useMutation({ mutationFn: api.demoScan, onSuccess: refresh });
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
      description="Kola lit et répond aux messages de votre numéro, comme WhatsApp Web."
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
          <p className="text-sm text-fg-3">Ouvrez WhatsApp sur ce téléphone au moins une fois toutes les deux semaines, sinon WhatsApp délie Kola.</p>
          <Button variant="danger" className="w-full" onClick={() => disconnect.mutate()} disabled={disconnect.isPending}>
            Déconnecter ce numéro
          </Button>
        </div>
      ) : state === 'qr' && data?.qr ? (
        <div className="space-y-4">
          <img src={data.qr} alt="Code QR de connexion WhatsApp" className="mx-auto size-64 rounded-card border border-line bg-white p-2" />
          <Steps items={STEPS} numbered />
          {data.simulated && (
            <Button variant="soft" className="w-full" onClick={() => scan.mutate()}>
              <DeviceMobile />
              Simuler le scan (aperçu)
            </Button>
          )}
        </div>
      ) : state === 'erreur' ? (
        <div className="space-y-4">
          <div className="flex gap-3 rounded-card border border-red-600/30 px-4 py-3 text-sm">
            <WarningCircle size={20} className="shrink-0 text-red-600" />
            <span>{data?.error ?? 'La connexion à WhatsApp a échoué.'}</span>
          </div>
          <Button size="lg" className="w-full" onClick={() => connect.mutate()} disabled={connect.isPending}>
            <ArrowClockwise />
            Réessayer
          </Button>
        </div>
      ) : state === 'connexion' || state === 'reconnexion' || connect.isPending ? (
        <p className="py-10 text-center text-sm text-fg-2">{state === 'reconnexion' ? 'WhatsApp se reconnecte…' : 'Connexion à WhatsApp…'}</p>
      ) : (
        <div className="space-y-4">
          {state === 'deconnecte' && (
            <p className="rounded-card bg-fg/[.04] px-4 py-3 text-sm text-fg-2">
              Le numéro a été délié depuis le téléphone. Scannez un nouveau code pour le relier.
            </p>
          )}
          <div>
            <span className="mb-2 block text-sm font-medium text-fg-2">Ce qu’il faut</span>
            <Steps items={BEFORE} />
          </div>
          <Button size="lg" className="w-full" onClick={() => connect.mutate()}>
            <WhatsappLogo weight="fill" />
            Afficher le code QR
          </Button>
        </div>
      )}
    </Dialog>
  );
}
