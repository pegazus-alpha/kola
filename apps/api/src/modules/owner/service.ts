// Assistant du propriétaire : il répond, dans l'app ou sur WhatsApp, aux questions sur ses clients.
import { and, eq, gte, isNotNull } from 'drizzle-orm';
import {
  formatDay,
  formatFCFA,
  formatPhone,
  ownerIntent,
  reportLines,
  reportPeriod,
  weeklyReport,
  type OwnerAnswer,
  type OwnerItem,
  type WeeklyReport,
} from '@kola/core';
import type { AppContext } from '../../context.js';
import { contacts, messages, payments } from '../../db/schema.js';
import type { AssistantService } from '../assistant/service.js';
import type { ContactsService } from '../contacts/service.js';
import type { ContactView } from '../contacts/view.js';

const who = (c: ContactView) => c.name || formatPhone(c.phone);
const short = (s: string, n = 90) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

export function createOwnerService({ db, clock }: AppContext, contactsService: ContactsService, assistant: AssistantService) {
  async function report(orgId: string): Promise<WeeklyReport> {
    const { from, to } = reportPeriod(clock());
    const [rows, msgs, pays, conversations, today] = await Promise.all([
      db
        .select({ createdAt: contacts.createdAt, quoteSentAt: contacts.quoteSentAt, quoteAmount: contacts.quoteAmount })
        .from(contacts)
        .where(eq(contacts.organizationId, orgId)),
      db
        .select({ direction: messages.direction, author: messages.author, sentAt: messages.sentAt })
        .from(messages)
        .where(and(eq(messages.organizationId, orgId), gte(messages.sentAt, from))),
      db
        .select({ amount: payments.amount, status: payments.status, paidAt: payments.paidAt })
        .from(payments)
        .where(and(eq(payments.organizationId, orgId), isNotNull(payments.paidAt))),
      contactsService.conversations(orgId),
      contactsService.today(orgId),
    ]);
    const handoffs = conversations.filter((c) => c.handoff && !c.handoff.answered).length;
    return weeklyReport({ from, to, contacts: rows, messages: msgs, payments: pays, handoffs, dueToday: today.length });
  }

  /** Données du jour résumées pour le modèle, quand la question sort des cas prévus. */
  function summary(all: ContactView[]): string {
    return all
      .slice(0, 40)
      .map((c) =>
        [
          who(c),
          c.company && `(${c.company})`,
          `étape ${c.stage}`,
          c.quoteAmount != null && `devis ${formatFCFA(c.quoteAmount)}`,
          c.paymentDue && `paiement en attente ${formatFCFA(c.paymentDue.amount)}`,
          c.wake?.due && `à relancer : ${c.wake.reason}`,
          c.handoff && !c.handoff.answered && 'attend votre réponse',
          c.notes && `notes : ${short(c.notes.replace(/\n/g, ' '), 120)}`,
          c.lastMessage && `dernier message : « ${short(c.lastMessage.body, 100)} »`,
        ]
          .filter(Boolean)
          .join(', '),
      )
      .join('\n');
  }

  return {
    report,

    async ask(orgId: string, question: string): Promise<OwnerAnswer> {
      const intent = ownerIntent(question);
      const empty = { items: [] as OwnerItem[], report: null };

      if (intent === 'relances') {
        const due = await contactsService.today(orgId);
        return {
          intent,
          text: due.length
            ? `${due.length} ${due.length > 1 ? 'clients à relancer' : 'client à relancer'} aujourd’hui.`
            : 'Personne à relancer aujourd’hui.',
          items: due.map((c) => ({ contactId: c.id, name: who(c), detail: c.wake!.reason, followUp: !!c.suggestion })),
          report: null,
        };
      }
      if (intent === 'attente') {
        const waiting = (await contactsService.conversations(orgId)).filter((c) => c.handoff && !c.handoff.answered);
        return {
          intent,
          text: waiting.length
            ? `${waiting.length} ${waiting.length > 1 ? 'clients attendent' : 'client attend'} votre réponse.`
            : 'Personne n’attend de réponse de votre part.',
          items: waiting.map((c) => ({
            contactId: c.id,
            name: who(c),
            detail: c.lastMessage ? `« ${short(c.lastMessage.body)} »` : c.handoff!.reason,
            followUp: false,
          })),
          report: null,
        };
      }
      if (intent === 'paiements') {
        const due = (await contactsService.list(orgId)).filter((c) => c.paymentDue?.status === 'en_attente');
        const total = due.reduce((s, c) => s + c.paymentDue!.amount, 0);
        return {
          intent,
          text: due.length ? `${formatFCFA(total)} en attente de paiement.` : 'Aucun paiement en attente.',
          items: due.map((c) => ({
            contactId: c.id,
            name: who(c),
            detail: `${formatFCFA(c.paymentDue!.amount)} depuis le ${formatDay(c.paymentDue!.dueDate)}`,
            followUp: !!c.suggestion,
          })),
          report: null,
        };
      }
      if (intent === 'devis') {
        const open = (await contactsService.list(orgId))
          .filter((c) => c.quoteAmount != null && c.stage !== 'perdu' && c.stage !== 'client')
          .sort((a, b) => b.quoteAmount! - a.quoteAmount!);
        const total = open.reduce((s, c) => s + c.quoteAmount!, 0);
        return {
          intent,
          text: open.length ? `${open.length} devis en cours, ${formatFCFA(total)} au total.` : 'Aucun devis en cours.',
          items: open.map((c) => ({ contactId: c.id, name: who(c), detail: `Devis de ${formatFCFA(c.quoteAmount)}`, followUp: !!c.suggestion })),
          report: null,
        };
      }
      if (intent === 'rapport') return { intent, text: 'Votre semaine avec Kola.', items: [], report: await report(orgId) };

      const help =
        'Demandez par exemple : qui relancer aujourd’hui, qui attend une réponse, les paiements en attente, les devis en cours ou le rapport de la semaine.';
      if (intent === 'aide' || !(await assistant.isConfigured(orgId))) return { intent, text: help, ...empty };

      const org = await contactsService.organization(orgId);
      const all = await contactsService.list(orgId);
      const system = [
        `Tu es Kola, l'assistant de ${org.ownerName || 'du propriétaire'} chez ${org.name}. Tu lui réponds à lui, pas à un client.`,
        `Nous sommes le ${clock().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}.`,
        'Réponds en français, en deux ou trois phrases, seulement à partir des fiches ci-dessous. Si l’information n’y est pas, dis-le simplement.',
        '',
        'Fiches clients :',
        summary(all) || '(aucune fiche)',
      ].join('\n');
      try {
        const text = await assistant.complete(orgId, [
          { role: 'system', content: system },
          { role: 'user', content: question },
        ]);
        const named = all.filter((c) => c.name && text.includes(c.name)).slice(0, 5);
        return {
          intent,
          text: text.trim(),
          items: named.map((c) => ({ contactId: c.id, name: who(c), detail: c.wake?.reason ?? c.stage, followUp: !!c.suggestion })),
          report: null,
        };
      } catch {
        return { intent, text: `Je n’ai pas pu joindre le modèle d’IA. ${help}`, ...empty };
      }
    },

    /** Texte du rapport pour WhatsApp. */
    async reportText(orgId: string): Promise<string> {
      return ['Kola : votre rapport de la semaine', '', ...reportLines(await report(orgId)).map((l) => `• ${l}`)].join('\n');
    },
  };
}

export type OwnerService = ReturnType<typeof createOwnerService>;
