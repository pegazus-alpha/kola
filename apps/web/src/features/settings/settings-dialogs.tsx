import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { ItemList } from '@/components/item-list';
import { Field, Input } from '@/components/ui/input';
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

export function CatalogDialog({ org, ...props }: Props & { org: OrganizationView }) {
  const qc = useQueryClient();
  const save = useMutation({
    mutationFn: api.saveCatalog,
    onSuccess: () => void qc.invalidateQueries({ queryKey: keys.organization }),
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <Dialog title="Catalogue" description="L’assistant donne ces prix aux clients." {...props}>
      <ItemList<CatalogEntry>
        items={org.catalog}
        fields={[
          { name: 'name', label: 'Produit', placeholder: 'Ciment CPJ 42,5', required: true },
          { name: 'price', label: 'Prix (F)', placeholder: '5 200', inputMode: 'numeric', required: true, width: 'half' },
          { name: 'unit', label: 'Unité', placeholder: 'sac de 50 kg', width: 'half' },
        ]}
        toValues={(i) => ({ name: i.name, price: String(i.price), unit: i.unit })}
        fromValues={(v) => {
          const price = Number((v.price ?? '').replace(/\D/g, ''));
          if (!price) return 'Indiquez le prix en francs';
          return { name: v.name ?? '', price, unit: v.unit ?? '' };
        }}
        render={(i) => ({ title: i.name, meta: `${money(i.price)}${i.unit ? ` · ${i.unit}` : ''}` })}
        onChange={(items) => save.mutateAsync(items)}
        saving={save.isPending}
        addLabel="Ajouter un produit"
        empty="Aucun produit pour l’instant"
      />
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
