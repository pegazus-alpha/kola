// Questions du propriétaire à son assistant : « qui relancer aujourd'hui ? », « qui m'attend ? », le rapport de la semaine.
import { addDays, normalize } from './dates.js';
import { formatFCFA } from './amounts.js';

export const OWNER_INTENTS = ['relances', 'attente', 'rapport', 'paiements', 'devis', 'aide', 'autre'] as const;
export type OwnerIntent = (typeof OWNER_INTENTS)[number];

const RULES: [OwnerIntent, RegExp][] = [
  ['rapport', /\b(rapport|bilan|resume|recap|semaine|chiffres)\b/],
  ['attente', /\b(attend|attendent|reprendre|repondre|sans reponse|besoin de moi|m'attend)\b/],
  ['paiements', /\b(paiement|paiements|paye|payer|regle|momo|orange money|encaiss)/],
  ['devis', /\b(devis|offre|proposition)s?\b/],
  ['relances', /\b(relanc\w*|rappeler|appeler|contacter|suivre)\b/],
  ['aide', /^(aide|help|\?|que peux[- ]tu faire|tu sais faire quoi)/],
];

/** Lit ce que le propriétaire demande. « autre » laisse la question au modèle d'IA. */
export function ownerIntent(question: string): OwnerIntent {
  const q = normalize(question);
  return RULES.find(([, re]) => re.test(q))?.[0] ?? 'autre';
}

export const OWNER_EXAMPLES = [
  'Qui relancer aujourd’hui ?',
  'Qui attend une réponse ?',
  'Rapport de la semaine',
  'Paiements en attente',
  'Devis en cours',
];

export interface ReportInput {
  from: Date;
  to: Date;
  contacts: { createdAt: Date; quoteSentAt: Date | null; quoteAmount: number | null }[];
  messages: { direction: 'in' | 'out'; author: string; sentAt: Date }[];
  payments: { amount: number; status: string; paidAt: Date | null }[];
  handoffs: number;
  dueToday: number;
}

export interface WeeklyReport {
  from: string;
  to: string;
  newClients: number;
  received: number;
  autoReplies: number;
  handoffs: number;
  quotes: number;
  quotesAmount: number;
  paid: number;
  paidAmount: number;
  followUps: number;
  dueToday: number;
}

/** Chiffres des 7 derniers jours. */
export function weeklyReport(i: ReportInput): WeeklyReport {
  const inRange = (d: Date | null) => !!d && d >= i.from && d <= i.to;
  const quotes = i.contacts.filter((c) => inRange(c.quoteSentAt));
  const paid = i.payments.filter((p) => p.status === 'paye' && inRange(p.paidAt));
  const msgs = i.messages.filter((m) => inRange(m.sentAt));
  return {
    from: i.from.toISOString(),
    to: i.to.toISOString(),
    newClients: i.contacts.filter((c) => inRange(c.createdAt)).length,
    received: msgs.filter((m) => m.direction === 'in').length,
    autoReplies: msgs.filter((m) => m.author === 'agent').length,
    handoffs: i.handoffs,
    quotes: quotes.length,
    quotesAmount: quotes.reduce((s, c) => s + (c.quoteAmount ?? 0), 0),
    paid: paid.length,
    paidAmount: paid.reduce((s, p) => s + p.amount, 0),
    followUps: msgs.filter((m) => m.author === 'relance').length,
    dueToday: i.dueToday,
  };
}

export function reportPeriod(now: Date): { from: Date; to: Date } {
  return { from: addDays(now, -7), to: now };
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n > 1 ? many : one}`;
const dayMonth = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });

/** Le rapport en quelques lignes, pour WhatsApp ou pour l'app. */
export function reportLines(r: WeeklyReport): string[] {
  return [
    `Du ${dayMonth(r.from)} au ${dayMonth(r.to)}`,
    `${plural(r.received, 'message reçu', 'messages reçus')}, ${plural(r.autoReplies, 'réponse', 'réponses')} de Kola`,
    `${plural(r.newClients, 'nouveau client', 'nouveaux clients')}`,
    `${plural(r.quotes, 'devis envoyé', 'devis envoyés')}${r.quotes ? ` (${formatFCFA(r.quotesAmount)})` : ''}`,
    `${plural(r.paid, 'paiement reçu', 'paiements reçus')}${r.paid ? ` (${formatFCFA(r.paidAmount)})` : ''}`,
    `${plural(r.followUps, 'relance envoyée', 'relances envoyées')}`,
    `${plural(r.handoffs, 'client attend', 'clients attendent')} votre réponse`,
    `${plural(r.dueToday, 'relance', 'relances')} à faire aujourd’hui`,
  ];
}

export interface OwnerItem {
  contactId: string;
  name: string;
  detail: string;
  /** Une relance est proposée : l'app montre « Aperçu de la relance ». */
  followUp: boolean;
}

export interface OwnerAnswer {
  intent: OwnerIntent;
  text: string;
  items: OwnerItem[];
  report: WeeklyReport | null;
}

/** La réponse en texte WhatsApp : la phrase, puis une ligne et un lien par client. */
export function formatOwnerAnswer(a: OwnerAnswer, appUrl: string): string {
  const base = appUrl.replace(/\/$/, '');
  const lines = [a.text];
  if (a.report) lines.push('', ...reportLines(a.report).map((l) => `• ${l}`));
  a.items.slice(0, 10).forEach((it, i) => lines.push('', `${i + 1}. ${it.name} : ${it.detail}`, `${base}/conversations/${it.contactId}`));
  if (a.items.length > 10) lines.push('', `Et ${a.items.length - 10} autres dans l’app : ${base}/relances`);
  return lines.join('\n');
}
