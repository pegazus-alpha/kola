import { ShieldCheck } from '@phosphor-icons/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Navigate } from 'react-router';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Empty, Skeleton } from '@/components/ui/empty';
import { Segmented } from '@/components/ui/segmented';
import { useSession } from '@/features/auth/require-session';
import { api, type AdminOrganization, type DriverName } from '@/lib/api';
import { formatPhone, shortDate } from '@/lib/format';

const STATE: Record<AdminOrganization['whatsapp']['state'], string> = {
  connecte: 'Connecté',
  qr: 'Attend le scan',
  connexion: 'Connexion…',
  reconnexion: 'Se reconnecte',
  deconnecte: 'Délié',
  erreur: 'Erreur',
  arrete: 'Non relié',
};

/** Administration de Kola : la bibliothèque WhatsApp de chaque entreprise se choisit ici, pas chez le client. */
export function AdminPage() {
  const session = useSession().data;
  const qc = useQueryClient();
  const { data, isPending } = useQuery({
    queryKey: ['admin'],
    queryFn: api.adminOrganizations,
    enabled: !!session?.isAdmin,
    refetchInterval: 10_000,
  });
  const setDriver = useMutation({
    mutationFn: ({ id, driver }: { id: string; driver: DriverName }) => api.setOrganizationDriver(id, driver),
    onSuccess: (s) => {
      void qc.invalidateQueries({ queryKey: ['admin'] });
      toast(s.state === 'qr' ? 'Bibliothèque changée : l’entreprise doit scanner un nouveau QR' : 'Bibliothèque changée');
    },
    onError: (e: Error) => toast.error(e.message),
  });
  if (session && !session.isAdmin) return <Navigate to="/conversations" replace />;

  return (
    <main className="min-w-0 flex-1 overflow-y-auto">
      <div className="mx-auto max-w-3xl px-4 py-6 md:px-8 md:py-10">
        <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">Administration</h1>
        <p className="pt-1 pb-5 text-sm text-fg-2">
          Baileys est léger et sans navigateur. whatsapp-web.js pilote un vrai WhatsApp Web et demande Chromium sur le serveur. Changer de
          bibliothèque d’une entreprise reliée lui demande de scanner un nouveau QR.
        </p>
        {isPending && <Skeleton className="h-24" />}
        {data?.length === 0 && <Empty icon={<ShieldCheck />} title="Aucune entreprise" />}
        <ul className="divide-y divide-line overflow-hidden rounded-card border border-line bg-panel">
          {data?.map((o) => (
            <li key={o.id} className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <b className="truncate font-medium">{o.name}</b>
                  <Badge tone={o.whatsapp.state === 'connecte' ? 'gold' : 'muted'}>{STATE[o.whatsapp.state]}</Badge>
                </div>
                <span className="block truncate text-sm text-fg-3">
                  {o.ownerEmail ?? 'sans compte'} · depuis le {shortDate(o.createdAt)}
                  {o.whatsapp.phone && ` · ${formatPhone(o.whatsapp.phone)}`}
                </span>
                {o.whatsapp.error && <span className="block text-sm text-red-700 dark:text-red-400">{o.whatsapp.error}</span>}
              </div>
              <div className="sm:w-64">
                <Segmented<DriverName>
                  value={o.whatsapp.driver}
                  onChange={(driver) => driver !== o.whatsapp.driver && setDriver.mutate({ id: o.id, driver })}
                  options={[
                    { value: 'baileys', label: 'Baileys' },
                    { value: 'wwebjs', label: 'whatsapp-web.js' },
                  ]}
                />
              </div>
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}
