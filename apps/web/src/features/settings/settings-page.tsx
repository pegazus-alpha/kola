import {
  Bell,
  CaretRight,
  ChartBar,
  Presentation,
  ShieldCheck,
  CircleHalf,
  Moon,
  Package,
  Robot,
  SignOut,
  Storefront,
  Sun,
  Wallet,
  WhatsappLogo,
  type Icon,
} from '@phosphor-icons/react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { Segmented } from '@/components/ui/segmented';
import { Switch } from '@/components/ui/switch';
import { api, type OrgSettings } from '@/lib/api';
import { useSession } from '@/features/auth/require-session';
import { WhatsappDialog } from '@/features/whatsapp/whatsapp-dialog';
import { formatPhone } from '@/lib/format';
import { keys, useOrganization, usePayments, useWhatsapp } from '@/lib/queries';
import { useTheme, type Theme } from '@/lib/theme';
import { CatalogDialog, PaymentsDialog, ProfileDialog } from './settings-dialogs';

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="px-1 pt-6 pb-2 text-sm font-medium text-fg-3">{title}</h2>
      <div className="divide-y divide-line overflow-hidden rounded-card border border-line bg-panel">{children}</div>
    </section>
  );
}

function Row({ icon: Icon, label, value, onClick }: { icon: Icon; label: string; value?: ReactNode; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex min-h-14 w-full items-center gap-3 px-4 text-left transition-colors hover:bg-fg/[.03]">
      <Icon size={20} className="text-fg-2" />
      <span className="flex-1">{label}</span>
      {value != null && <span className="truncate text-sm text-fg-3">{value}</span>}
      <CaretRight size={16} className="text-fg-3" />
    </button>
  );
}

function Toggle({
  icon: Icon,
  label,
  help,
  checked,
  onChange,
}: {
  icon: Icon;
  label: string;
  help: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex min-h-14 cursor-pointer items-center gap-3 px-4 py-2">
      <Icon size={20} className="text-fg-2" />
      <span className="flex-1">
        {label}
        <span className="block text-xs text-fg-3">{help}</span>
      </span>
      <Switch checked={checked} onCheckedChange={onChange} aria-label={label} />
    </label>
  );
}

export function SettingsPage() {
  const { theme, setTheme } = useTheme();
  const { data: org } = useOrganization();
  const received = usePayments().data?.length ?? 0;
  const [dialog, setDialog] = useState<'profile' | 'catalog' | 'payments' | 'whatsapp' | null>(null);
  const wa = useWhatsapp().data;
  const qc = useQueryClient();
  const navigate = useNavigate();
  const session = useSession().data;

  const settings = useMutation({
    mutationFn: (s: Partial<OrgSettings>) => api.updateOrganization({ settings: s }),
    onSuccess: (o) => {
      qc.setQueryData(keys.organization, (old: typeof org) => old && { ...old, ...o });
      void qc.invalidateQueries({ queryKey: keys.contacts });
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const logout = useMutation({
    mutationFn: api.logout,
    onSuccess: () => {
      qc.clear();
      navigate('/connexion', { replace: true });
    },
  });

  return (
    <main className="min-w-0 flex-1 overflow-y-auto">
      <div className="mx-auto max-w-2xl px-4 py-6 md:px-8 md:py-10">
        <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">Réglages</h1>

        <Card title="Apparence">
          <div className="p-2">
            <Segmented<Theme>
              value={theme}
              onChange={setTheme}
              options={[
                { value: 'auto', label: 'Auto', icon: <CircleHalf /> },
                { value: 'light', label: 'Clair', icon: <Sun /> },
                { value: 'dark', label: 'Sombre', icon: <Moon /> },
              ]}
            />
          </div>
        </Card>

        {org && (
          <>
            <Card title="WhatsApp">
              <Row
                icon={WhatsappLogo}
                label="Numéro relié"
                value={wa?.state === 'connecte' ? (wa.phone ? formatPhone(wa.phone) : 'Connecté') : 'Non connecté'}
                onClick={() => setDialog('whatsapp')}
              />
            </Card>

            <Card title="Entreprise">
              <Row icon={Storefront} label="Profil" value={org.name} onClick={() => setDialog('profile')} />
              <Row icon={Package} label="Catalogue" value={`${org.catalog.length} articles`} onClick={() => setDialog('catalog')} />
              <Row icon={Wallet} label="Paiements reçus" value={received ? String(received) : undefined} onClick={() => setDialog('payments')} />
            </Card>

            <Card title="Agent Kola">
              <Toggle
                icon={Robot}
                label="Réponses automatiques"
                help="Kola répond seul aux questions simples"
                checked={org.settings.autoReply}
                onChange={(v) => settings.mutate({ autoReply: v })}
              />
              <Toggle
                icon={Bell}
                label="Relances automatiques"
                help="Chaque matin à 9 h, sauf les grosses commandes"
                checked={org.settings.autoFollowUp}
                onChange={(v) => settings.mutate({ autoFollowUp: v })}
              />
              <Toggle
                icon={ChartBar}
                label="Rapport de la semaine"
                help={`Le lundi à ${org.settings.briefingHour} h, sur votre WhatsApp`}
                checked={org.settings.weeklyReport}
                onChange={(v) => settings.mutate({ weeklyReport: v })}
              />
            </Card>

            {session?.isAdmin && (
              <Card title="Administration">
                <Row icon={ShieldCheck} label="Entreprises et bibliothèque WhatsApp" onClick={() => navigate('/admin')} />
              </Card>
            )}

            <Card title="Démonstration">
              <Toggle
                icon={Presentation}
                label="Mode démonstration"
                help="Écrivez comme un client et voyez Kola répondre. Rien ne part sur WhatsApp. Les essais sont effacés à la sortie."
                checked={org.settings.demoMode}
                onChange={(v) => settings.mutate({ demoMode: v }, { onSuccess: () => void qc.invalidateQueries({ queryKey: keys.conversations }) })}
              />
            </Card>
          </>
        )}

        <Card title="Compte">
          <button
            type="button"
            onClick={() => logout.mutate()}
            className="flex min-h-14 w-full items-center gap-3 px-4 text-left text-red-700 transition-colors hover:bg-red-600/5 dark:text-red-400"
          >
            <SignOut size={20} />
            Se déconnecter
          </button>
        </Card>
        <p className="px-1 pt-6 text-xs text-fg-3">Kola par Flag Technology</p>
      </div>
      {org && (
        <>
          <ProfileDialog org={org} open={dialog === 'profile'} onOpenChange={(o) => setDialog(o ? 'profile' : null)} />
          <CatalogDialog org={org} open={dialog === 'catalog'} onOpenChange={(o) => setDialog(o ? 'catalog' : null)} />
          <WhatsappDialog open={dialog === 'whatsapp'} onOpenChange={(o) => setDialog(o ? 'whatsapp' : null)} />
          <PaymentsDialog open={dialog === 'payments'} onOpenChange={(o) => setDialog(o ? 'payments' : null)} />
        </>
      )}
    </main>
  );
}
