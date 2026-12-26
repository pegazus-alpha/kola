import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field, Input, Select, Textarea } from '@/components/ui/input';
import { Segmented } from '@/components/ui/segmented';
import { api, type ContactView } from '@/lib/api';
import { amountInput, parseInput, STAGES } from '@/lib/format';
import { refreshContactViews, useContactAction, useUpdateContact } from '@/lib/queries';

type Props = { open: boolean; onOpenChange: (o: boolean) => void };
const blank = (v: FormDataEntryValue | null) => (String(v ?? '').trim() === '' ? null : String(v));

export function EditContactDialog({ contact: c, ...props }: Props & { contact: ContactView }) {
  const update = useUpdateContact();
  const lost = useContactAction((id) => api.markLost(id), 'Affaire marquée perdue');
  return (
    <Dialog title="Modifier la fiche" {...props}>
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          update.mutate(
            {
              id: c.id,
              arg: {
                name: String(f.get('name')),
                company: String(f.get('company')),
                phone: String(f.get('phone')),
                stage: f.get('stage') as ContactView['stage'],
                quoteAmount: parseInput(f.get('quoteAmount')),
                promiseDate: blank(f.get('promiseDate')),
                contractEnd: blank(f.get('contractEnd')),
                notes: String(f.get('notes')),
              },
            },
            { onSuccess: () => props.onOpenChange(false) },
          );
        }}
      >
        <Field label="Nom">
          <Input name="name" defaultValue={c.name} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Entreprise">
            <Input name="company" defaultValue={c.company} />
          </Field>
          <Field label="Téléphone">
            <Input name="phone" type="tel" defaultValue={c.phone} />
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Étape">
            <Select name="stage" defaultValue={c.stage}>
              {Object.entries(STAGES).map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Devis (F)">
            <Input name="quoteAmount" inputMode="numeric" defaultValue={amountInput(c.quoteAmount)} />
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Revient le">
            <Input name="promiseDate" type="date" defaultValue={c.promiseDate ?? ''} />
          </Field>
          <Field label="Fin de contrat">
            <Input name="contractEnd" type="date" defaultValue={c.contractEnd ?? ''} />
          </Field>
        </div>
        <Field label="Notes">
          <Textarea name="notes" rows={3} defaultValue={c.notes} />
        </Field>
        <div className="flex gap-2 pt-1">
          <Button className="flex-1" disabled={update.isPending}>
            Enregistrer
          </Button>
          <Button
            type="button"
            variant="danger"
            onClick={() => lost.mutate({ id: c.id, arg: undefined }, { onSuccess: () => props.onOpenChange(false) })}
          >
            Affaire perdue
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

export function PaymentDialog({ contact: c, ...props }: Props & { contact: ContactView }) {
  const [operator, setOperator] = useState<'mtn' | 'orange'>('mtn');
  const pay = useContactAction((id, arg: { amount: number; operator: 'mtn' | 'orange' }) => api.requestPayment(id, arg), 'Lien de paiement envoyé');
  return (
    <Dialog title="Lien de paiement" description="Le client reçoit le lien sur WhatsApp." {...props}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          const amount = parseInput(new FormData(e.currentTarget).get('amount'));
          if (!amount) return toast.error('Indiquez un montant');
          pay.mutate({ id: c.id, arg: { amount, operator } }, { onSuccess: () => props.onOpenChange(false) });
        }}
      >
        <Input
          name="amount"
          inputMode="numeric"
          aria-label="Montant en francs"
          className="h-14 text-center font-mono text-2xl"
          defaultValue={amountInput(c.paymentDue?.amount ?? c.quoteAmount)}
          required
        />
        <Segmented
          value={operator}
          onChange={setOperator}
          options={[
            { value: 'mtn', label: 'MTN MoMo' },
            { value: 'orange', label: 'Orange Money' },
          ]}
        />
        <Button size="lg" className="w-full" disabled={pay.isPending}>
          Envoyer le lien
        </Button>
      </form>
    </Dialog>
  );
}

export function NewContactDialog(props: Props) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const create = useMutation({
    mutationFn: api.createContact,
    onSuccess: (c) => {
      refreshContactViews(qc, c.id);
      toast('Client ajouté');
      props.onOpenChange(false);
      navigate(`/clients/${c.id}`);
    },
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <Dialog title="Nouveau client" {...props}>
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          create.mutate({
            name: String(f.get('name')),
            phone: String(f.get('phone')),
            company: String(f.get('company')),
            quoteAmount: parseInput(f.get('quoteAmount')),
          });
        }}
      >
        <Field label="Nom">
          <Input name="name" required autoFocus />
        </Field>
        <Field label="Téléphone WhatsApp">
          <Input name="phone" type="tel" placeholder="6XX XX XX XX" required />
        </Field>
        <Field label="Entreprise">
          <Input name="company" />
        </Field>
        <Field label="Devis (F)">
          <Input name="quoteAmount" inputMode="numeric" />
        </Field>
        <Button size="lg" className="w-full" disabled={create.isPending}>
          Ajouter
        </Button>
      </form>
    </Dialog>
  );
}
