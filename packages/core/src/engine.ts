// Moteur de priorités par « date de réveil ».
// Chaque contact porte une prochaine date de contact (réveil) et un niveau de signal.
// Le point du matin liste tous ceux dont le réveil sonne aujourd'hui, du plus chaud au plus froid.
//
// Échelle (du plus chaud au plus froid) :
// 1 promesse datée arrivée à échéance › 2 le contact attend notre réponse
// 3 devis raisonnable non daté qui vieillit › 4 « je vais vous revenir »
// 5 gros devis non daté (relance discrète, 30 jours minimum) › 6 disparu sans réponse
import { addDays, diffDays, startOfDay, formatDay, formatAgo, type DateInput } from './dates.js';
import { formatFCFA } from './amounts.js';
import type { Intent } from './intent.js';

export const STAGES = {
  nouveau: 'Nouveau',
  discussion: 'En discussion',
  devis: 'Devis envoyé',
  gagne: 'Gagné',
  client: 'Client',
  perdu: 'Perdu',
} as const;
export type Stage = keyof typeof STAGES;

export const LEVELS = {
  1: { key: 'promesse', label: 'Promesse datée' },
  2: { key: 'attend', label: 'Attend une réponse' },
  3: { key: 'devis', label: 'Devis à relancer' },
  4: { key: 'reviendra', label: 'Va revenir' },
  5: { key: 'gros_devis', label: 'Gros devis' },
  6: { key: 'disparu', label: 'Sans nouvelles' },
} as const;
export type Level = keyof typeof LEVELS;
export type WakeKey = (typeof LEVELS)[Level]['key'];

export const DEFAULT_RULES = {
  reasonableQuoteDays: 3, // devis raisonnable : 1re relance après 3 jours…
  reasonableRepeatDays: 4, // …puis tous les 4 jours
  willGetBackDays: 7, // « je vais revenir » : on patiente une semaine
  bigQuoteDays: 30, // gros devis non daté : 30 jours minimum
  silentDays: 14, // disparu : on retente après 2 semaines
  silentAfterFollowUps: 2, // au bout de 2 relances sans réponse, le contact est « disparu »
  contractNoticeDays: 14, // fin de contrat : prévenir 14 jours avant
};
export type Rules = typeof DEFAULT_RULES;

export interface PaymentDue {
  amount: number;
  dueDate: DateInput | null;
  status: 'en_attente' | 'paye';
  paymentId?: string;
}

/** Ce que le moteur a besoin de savoir d'un contact. */
export interface ContactSnapshot {
  name?: string | null;
  stage: Stage;
  createdAt?: DateInput | null;
  lastInboundAt?: DateInput | null;
  lastOutboundAt?: DateInput | null;
  lastIntent?: Intent | 'nouveau' | null;
  quoteAmount?: number | null;
  quoteSentAt?: DateInput | null;
  promiseDate?: DateInput | null;
  contractEnd?: DateInput | null;
  paymentDue?: PaymentDue | null;
  snoozedUntil?: DateInput | null;
  cooldownUntil?: DateInput | null;
  manualWake?: DateInput | null;
  followUpsWithoutReply?: number | null;
}

export interface Wake {
  level: Level;
  key: WakeKey;
  label: string;
  wakeDate: Date;
  due: boolean;
  overdueDays: number;
  reason: string;
  amount: number | null;
  big: boolean;
  theyWroteLast: boolean;
  lastContact: Date;
  ageDays?: number;
  contract?: boolean;
  promise?: boolean;
}

export interface Threshold {
  value: number;
  source: 'manuel' | 'défaut' | 'auto';
  sample: number;
}

const median = (arr: number[]): number => {
  const s = [...arr].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
};

/**
 * Seuil « gros devis », calibré sur l'historique de la PME : au-dessus de `multiplier` × devis médian.
 * Avant 3 devis, on prend une valeur par défaut.
 */
export function bigQuoteThreshold(
  quoteAmounts: number[],
  settings: { manualThreshold?: number | null; thresholdMultiplier?: number; defaultThreshold?: number } = {},
): Threshold {
  const amounts = quoteAmounts.filter((a) => a > 0);
  if (settings.manualThreshold) return { value: settings.manualThreshold, source: 'manuel', sample: amounts.length };
  if (amounts.length < 3) return { value: settings.defaultThreshold ?? 1_000_000, source: 'défaut', sample: amounts.length };
  return { value: Math.round(median(amounts) * (settings.thresholdMultiplier ?? 2)), source: 'auto', sample: amounts.length };
}

const HOT_INTENTS: ReadonlyArray<string> = ['demande', 'accord', 'negociation', 'plainte', 'humain', 'neutre', 'paiement_fait', 'nouveau'];

/** Calcule le réveil d'un contact. Rend null s'il n'y a rien à relancer (perdu, client sans échéance…). */
export function computeWake(c: ContactSnapshot, now: Date = new Date(), opts: { rules?: Partial<Rules>; threshold?: number } = {}): Wake | null {
  const R = { ...DEFAULT_RULES, ...opts.rules };
  const threshold = opts.threshold ?? 1_000_000;
  const today = startOfDay(now);
  const lastIn = c.lastInboundAt ? new Date(c.lastInboundAt) : null;
  const lastOut = c.lastOutboundAt ? new Date(c.lastOutboundAt) : null;
  const lastContact =
    [lastIn, lastOut].filter((d): d is Date => d !== null).sort((a, b) => b.getTime() - a.getTime())[0] ??
    (c.createdAt ? new Date(c.createdAt) : today);
  const theyWroteLast = !!lastIn && (!lastOut || lastIn > lastOut);
  const big = !!c.quoteAmount && c.quoteAmount > threshold;
  const amount = c.paymentDue?.amount ?? c.quoteAmount ?? null;
  const followUps = c.followUpsWithoutReply ?? 0;

  const res = (level: Level, wake: Date, reason: string, extra: Partial<Wake> = {}): Wake => {
    let wakeDate = startOfDay(wake);
    let r = reason;
    if (c.snoozedUntil && startOfDay(c.snoozedUntil) > wakeDate) {
      wakeDate = startOfDay(c.snoozedUntil);
      r += ` · reporté au ${formatDay(wakeDate)}`;
    }
    if (c.cooldownUntil && startOfDay(c.cooldownUntil) > wakeDate) wakeDate = startOfDay(c.cooldownUntil);
    if (c.manualWake) {
      wakeDate = startOfDay(c.manualWake);
      r = `Date fixée par vous · ${reason}`;
    }
    const overdue = diffDays(today, wakeDate);
    return {
      level,
      ...LEVELS[level],
      wakeDate,
      due: overdue >= 0,
      overdueDays: Math.max(0, overdue),
      reason: r,
      amount,
      big,
      theyWroteLast,
      lastContact,
      ...extra,
    };
  };

  if (c.stage === 'perdu') return null;

  // Paiement attendu à une date : promesse datée.
  if (c.paymentDue && c.paymentDue.status !== 'paye' && c.paymentDue.dueDate) {
    const d = new Date(c.paymentDue.dueDate);
    const when = diffDays(d, today) === 0 ? "aujourd'hui" : 'le ' + formatDay(d);
    return res(1, d, `Paiement de ${formatFCFA(c.paymentDue.amount)} attendu ${when}`);
  }
  // Le contact a écrit en dernier et attend notre réponse, sauf si le contenu dit le contraire.
  if (theyWroteLast && lastIn && HOT_INTENTS.includes(c.lastIntent ?? 'nouveau')) {
    if (!(c.lastIntent === 'neutre' && c.stage === 'client')) {
      return res(2, lastIn, `Vous a écrit ${formatAgo(lastIn, now)}, sans réponse de votre part`);
    }
  }
  // Promesse datée du contact.
  if (c.promiseDate && c.lastIntent === 'promesse_datee') {
    const d = new Date(c.promiseDate);
    const pastDays = diffDays(today, d);
    const reason =
      pastDays > 0
        ? `Avait promis pour le ${formatDay(d)} (il y a ${pastDays} j)`
        : `A promis de revenir ${diffDays(d, today) === 0 ? "aujourd'hui" : 'le ' + formatDay(d)}`;
    return res(1, d, reason, { promise: true });
  }
  // Fin de contrat : rappel avant l'échéance.
  if (c.contractEnd) {
    const end = new Date(c.contractEnd);
    if (diffDays(end, today) >= -30) {
      return res(2, addDays(end, -R.contractNoticeDays), `Contrat qui se termine le ${formatDay(end)}`, { contract: true });
    }
  }
  if (c.stage === 'client' || c.stage === 'gagne') return null;

  // « Je vais vous revenir » : on patiente ; gros devis, 30 jours minimum.
  if (c.lastIntent === 'revenir' && lastIn) {
    const days = big ? R.bigQuoteDays : R.willGetBackDays;
    return res(
      big ? 5 : 4,
      addDays(lastIn, days),
      `A dit qu'il reviendrait ${formatAgo(lastIn, now)}${big ? ' · gros devis, relance discrète' : ''}`,
    );
  }
  // Disparu : plusieurs relances sans aucune réponse.
  const silent = !!lastOut && (!lastIn || lastOut > lastIn);
  if (silent && lastOut && followUps >= R.silentAfterFollowUps && !big) {
    return res(6, addDays(lastOut, R.silentDays), `Aucune réponse après ${followUps} relances`);
  }
  // Devis envoyé, sans réponse datée.
  if (c.quoteAmount && (c.stage === 'devis' || c.quoteSentAt)) {
    const sent = new Date(c.quoteSentAt ?? lastContact);
    if (big) {
      return res(
        5,
        addDays(lastContact, R.bigQuoteDays),
        `Gros devis (${formatFCFA(c.quoteAmount)}) envoyé ${formatAgo(sent, now)} · on reste discret`,
      );
    }
    const base = followUps > 0 ? R.reasonableRepeatDays : R.reasonableQuoteDays;
    return res(3, addDays(lastContact, base), `Devis de ${formatFCFA(c.quoteAmount)} envoyé ${formatAgo(sent, now)}, sans réponse`, {
      ageDays: diffDays(today, sent),
    });
  }
  if (silent && lastOut) {
    return res(6, addDays(lastOut, followUps ? R.silentDays : 5), `Pas de réponse à votre dernier message (${formatAgo(lastOut, now)})`);
  }
  if (theyWroteLast && lastIn) return res(4, addDays(lastIn, R.willGetBackDays), `Dernier échange ${formatAgo(lastIn, now)}`);
  return res(6, addDays(lastContact, R.silentDays), 'Aucun échange récent');
}

/** Ordre du point du matin : niveau, puis ancienneté ou retard, puis « a répondu » en départage. */
export function compareWake(a: Wake, b: Wake): number {
  if (a.level !== b.level) return a.level - b.level;
  if (a.level === 3 && (a.ageDays ?? 0) !== (b.ageDays ?? 0)) return (b.ageDays ?? 0) - (a.ageDays ?? 0);
  if (a.overdueDays !== b.overdueDays) return b.overdueDays - a.overdueDays;
  if (a.theyWroteLast !== b.theyWroteLast) return a.theyWroteLast ? -1 : 1;
  return (b.amount ?? 0) - (a.amount ?? 0);
}

export interface BusinessInfo {
  name?: string | null;
  ownerName?: string | null;
}

/** Message de relance proposé, poli et adapté au niveau (gros devis : ton discret). */
export function suggestFollowUp(c: ContactSnapshot, wake: Wake | null, business: BusinessInfo = {}): string {
  const hello = `Bonjour ${c.name ?? ''}`.trim() + ', ';
  const me = business.ownerName ? ` ${business.ownerName}` : '';
  const amt = c.quoteAmount ? formatFCFA(c.quoteAmount) : null;
  switch (wake?.key) {
    case 'promesse':
      if (c.paymentDue) {
        const when = wake.overdueDays ? 'le ' + formatDay(c.paymentDue.dueDate) : "aujourd'hui";
        return `${hello}j'espère que vous allez bien. Je me permets de vous rappeler le règlement de ${formatFCFA(c.paymentDue.amount)} prévu ${when}. Je peux vous envoyer le lien de paiement MoMo ou Orange Money si c'est plus simple.`;
      }
      return `${hello}j'espère que vous allez bien. Comme convenu, je reviens vers vous${amt ? ` au sujet du devis de ${amt}` : ''}. Avez-vous pu avancer de votre côté ?`;
    case 'attend':
      if (wake.contract) {
        return `${hello}votre contrat avec ${business.name ?? 'nous'} arrive à son terme le ${formatDay(c.contractEnd)}. Souhaitez-vous qu'on prépare le renouvellement ?`;
      }
      return `${hello}merci pour votre message. Je reviens vers vous tout de suite${me ? ',' + me : ''}.`;
    case 'devis':
      return `${hello}j'espère que vous allez bien. Avez-vous eu le temps de regarder le devis${amt ? ` de ${amt}` : ''} ? Je reste disponible si vous avez des questions.`;
    case 'reviendra':
      return `${hello}j'espère que tout va bien de votre côté. Je prends simplement de vos nouvelles, sans vous presser. Avez-vous pu y réfléchir ?`;
    case 'gros_devis':
      return `${hello}j'espère que vous allez bien. Je reste à votre disposition pour toute question sur notre proposition, quand le moment sera venu pour vous.`;
    case 'disparu':
      return `${hello}je me permets de revenir vers vous une dernière fois. Si ce n'est plus d'actualité, pas de souci, dites-le-moi simplement. Belle journée.`;
    default:
      return `${hello}j'espère que vous allez bien.`;
  }
}
