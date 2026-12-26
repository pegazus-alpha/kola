import {
  Alarm,
  CalendarBlank,
  CaretLeft,
  ChatTeardropText,
  ClockCountdown,
  Note,
  NotePencil,
  PaperPlaneTilt,
  PencilSimple,
  Wallet,
  type Icon,
} from '@phosphor-icons/react';
import { useState, type ReactNode } from 'react';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/empty';
import { api, type ContactView } from '@/lib/api';
import { displayName, formatPhone, money, shortDate, STAGES } from '@/lib/format';
import { useContact, useContactAction } from '@/lib/queries';
import { FollowUpDialog } from '@/features/followups/follow-up-dialog';
import { EditContactDialog, PaymentDialog } from './contact-dialogs';

function Row({ icon: Icon, label, children }: { icon: Icon; label: string; children: ReactNode }) {
  return (
    <div className="flex items-start gap-3 border-t border-line py-3">
      <Icon size={20} className="mt-0.5 shrink-0 text-fg-3" />
      <div className="min-w-0 flex-1">
        <div className="text-xs text-fg-3">{label}</div>
        <div className="text-[15px]">{children}</div>
      </div>
    </div>
  );
}

function Body({ c }: { c: ContactView }) {
  const [dialog, setDialog] = useState<'edit' | 'pay' | 'follow' | null>(null);
  const snooze = useContactAction(
    (id, days: number) => api.snooze(id, days),
    (d) => `Relance dans ${d} jours`,
  );
  const amount = c.paymentDue?.amount ?? c.quoteAmount;
  const won = c.stage === 'gagne' || c.stage === 'client';

  return (
    <>
      <div className="flex flex-col items-center gap-2 pb-5 text-center">
        <Avatar name={displayName(c)} className="size-16 text-xl" />
        <h2 className="text-xl font-semibold">{displayName(c)}</h2>
        <p className="text-sm text-fg-3">
          {c.company && `${c.company} · `}
          {formatPhone(c.phone)}
        </p>
        <Badge tone={won ? 'gold' : 'muted'}>{STAGES[c.stage]}</Badge>
      </div>
      <div className="grid grid-cols-2 gap-2 pb-4">
        <Button onClick={() => setDialog('pay')}>
          <Wallet />
          Paiement
        </Button>
        <Button variant="soft" onClick={() => setDialog('edit')}>
          <PencilSimple />
          Modifier
        </Button>
      </div>
      <Row icon={Alarm} label="Prochaine relance">
        {c.wake ? (
          <>
            {c.wake.due ? 'Aujourd’hui' : shortDate(c.wake.date)}
            <span className="block text-sm text-fg-3">{c.wake.reason}</span>
          </>
        ) : (
          'Aucune'
        )}
      </Row>
      {amount != null && (
        <Row icon={Note} label={c.paymentDue ? 'Paiement attendu' : 'Devis'}>
          <span className="font-mono">{money(amount)}</span>
        </Row>
      )}
      {c.promiseDate && (
        <Row icon={CalendarBlank} label="Revient le">
          {shortDate(c.promiseDate)}
        </Row>
      )}
      {c.contractEnd && (
        <Row icon={ClockCountdown} label="Fin de contrat">
          {shortDate(c.contractEnd)}
        </Row>
      )}
      <Row icon={ChatTeardropText} label="Premier contact">
        {shortDate(c.createdAt)}
      </Row>
      {c.notes && (
        <Row icon={NotePencil} label="Notes">
          <span className="whitespace-pre-wrap">{c.notes}</span>
        </Row>
      )}
      {c.wake && (
        <div className="flex gap-2 border-t border-line pt-4 [&>*]:flex-1">
          {c.wake.due && (
            <Button variant="soft" onClick={() => setDialog('follow')}>
              <PaperPlaneTilt />
              Relancer
            </Button>
          )}
          <Button variant="ghost" onClick={() => snooze.mutate({ id: c.id, arg: 7 })}>
            <ClockCountdown />
            Dans 7 jours
          </Button>
        </div>
      )}
      <EditContactDialog key={`e${c.id}`} contact={c} open={dialog === 'edit'} onOpenChange={(o) => setDialog(o ? 'edit' : null)} />
      <FollowUpDialog contact={dialog === 'follow' ? c : null} onOpenChange={(o) => !o && setDialog(null)} />
      <PaymentDialog key={`p${c.id}`} contact={c} open={dialog === 'pay'} onOpenChange={(o) => setDialog(o ? 'pay' : null)} />
    </>
  );
}

/** Fiche client : à droite de la conversation sur grand écran, en panneau ailleurs. */
export function ContactPanel({ id, onBack }: { id: string; onBack?: () => void }) {
  const { data } = useContact(id);
  return (
    <div className="px-5 pt-5 pb-8">
      {onBack && (
        <Button variant="ghost" size="sm" className="-ml-2 mb-2" onClick={onBack}>
          <CaretLeft />
          Retour
        </Button>
      )}
      {data ? (
        <Body c={data.contact} />
      ) : (
        <div className="flex flex-col items-center gap-3">
          <Skeleton className="size-16 rounded-full" />
          <Skeleton className="h-6 w-40" />
        </div>
      )}
    </div>
  );
}
