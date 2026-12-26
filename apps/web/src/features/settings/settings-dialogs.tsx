import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field, Input, Textarea } from '@/components/ui/input';
import { api, type CatalogEntry, type OrganizationView } from '@/lib/api';
import { displayName, money } from '@/lib/format';
import { keys, refreshContactViews, useContacts, usePayments } from '@/lib/queries';

type Props = { open: boolean; onOpenChange: (o: boolean) => void };

export function ProfileDialog({ org, ...props }: Props & { org: OrganizationView }) {
  const qc = useQueryClient();
  const save = useMutation({
    mutationFn: api.updateOrganization,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: keys.organization });
      void qc.invalidateQueries({ queryKey: keys.me });
      toast('Profil enregistré');
      props.onOpenChange(false);
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const fields: [keyof OrganizationView & string, string, string?][] = [
    ['name', 'Entreprise'],
    ['ownerName', 'Votre prénom'],
    ['ownerPhone', 'Votre WhatsApp', 'tel'],
    ['address', 'Adresse'],
    ['hours', 'Horaires'],
    ['mtnNumber', 'Numéro MTN MoMo', 'tel'],
    ['orangeNumber', 'Numéro Orange Money', 'tel'],
  ];
  return (
    <Dialog title="Profil de l’entreprise" {...props}>
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate(Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>);
        }}
      >
        {fields.map(([name, label, type]) => (
          <Field key={name} label={label}>
            <Input name={name} type={type ?? 'text'} defaultValue={String(org[name] ?? '')} required={name === 'name'} />
          </Field>
        ))}
        <Button size="lg" className="w-full" disabled={save.isPending}>
          Enregistrer
        </Button>
      </form>
    </Dialog>
  );
}

const toText = (items: CatalogEntry[]) => items.map((i) => [i.name, i.price, i.unit].filter((x) => x !== '').join(' ; ')).join('\n');
function fromText(text: string): CatalogEntry[] {
  return text
    .split('\n')
    .map((line) => line.split(';').map((s) => s.trim()))
    .filter(([name, price]) => name && Number(String(price).replace(/\D/g, '')))
    .map(([name, price, unit]) => ({ name: name!, price: Number(String(price).replace(/\D/g, '')), unit: unit ?? '' }));
}

export function CatalogDialog({ org, ...props }: Props & { org: OrganizationView }) {
  const qc = useQueryClient();
  const save = useMutation({
    mutationFn: api.saveCatalog,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: keys.organization });
      toast('Catalogue enregistré');
      props.onOpenChange(false);
    },
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <Dialog title="Catalogue" description="Un article par ligne : nom ; prix ; unité" {...props}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate(fromText(String(new FormData(e.currentTarget).get('catalog'))));
        }}
      >
        <Textarea name="catalog" rows={9} className="font-mono text-sm" defaultValue={toText(org.catalog)} aria-label="Articles" />
        <Button size="lg" className="w-full" disabled={save.isPending}>
          Enregistrer
        </Button>
      </form>
    </Dialog>
  );
}

export function PaymentsDialog(props: Props) {
  const { data } = usePayments();
  const contacts = useContacts().data ?? [];
  const qc = useQueryClient();
  const confirm = useMutation({
    mutationFn: api.confirmPayment,
    onSuccess: (r) => {
      refreshContactViews(qc, r.contact.id);
      toast('Paiement confirmé, reçu envoyé');
    },
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <Dialog title="Paiements" {...props}>
      {!data?.length && <p className="text-sm text-fg-2">Aucun lien envoyé. Créez-en un depuis la fiche d’un client.</p>}
      <ul className="divide-y divide-line">
        {data?.map((p) => {
          const c = contacts.find((x) => x.id === p.contactId);
          return (
            <li key={p.id} className="flex items-center gap-3 py-3">
              <div className="min-w-0 flex-1">
                <b className="block truncate font-medium">{c ? displayName(c) : 'Client'}</b>
                <span className="text-xs text-fg-3">
                  {p.operator === 'orange' ? 'Orange Money' : 'MTN MoMo'} · {p.ref}
                </span>
              </div>
              <span className="font-mono text-sm">{money(p.amount)}</span>
              {p.status === 'paye' ? (
                <Badge tone="gold">Reçu</Badge>
              ) : (
                <Button size="sm" variant="soft" onClick={() => confirm.mutate(p.id)}>
                  Confirmer
                </Button>
              )}
            </li>
          );
        })}
      </ul>
    </Dialog>
  );
}
