// Kola — moteur de priorités par « date de réveil ».
// Chaque contact porte une prochaine date de contact (réveil) et un niveau de signal.
// Le briefing du matin = tous ceux dont le réveil sonne aujourd'hui, du plus chaud au plus froid.
//
// Échelle validée avec Maxime (du plus chaud au plus froid) :
// 1 promesse datée arrivée à échéance  › 2 le contact vient d'écrire / attend notre réponse
// 3 devis raisonnable non daté qui vieillit › 4 « je vais vous revenir »
// 5 gros devis non daté (relance discrète, 30 jours minimum) › 6 disparu sans réponse
import { addDays, diffDays, startOfDay, formatDay, formatAgo } from './dates.js';
import { formatFCFA } from './amounts.js';

export const LEVELS = {
  1: { key: 'promesse', label: 'Promesse datée', temp: 'chaud' },
  2: { key: 'attend', label: 'Attend une réponse', temp: 'chaud' },
  3: { key: 'devis', label: 'Devis à relancer', temp: 'tiede' },
  4: { key: 'reviendra', label: 'Va revenir', temp: 'tiede' },
  5: { key: 'gros_devis', label: 'Gros devis', temp: 'froid' },
  6: { key: 'disparu', label: 'Sans nouvelles', temp: 'froid' },
};
export const DEFAULT_RULES = {
  reasonableQuoteDays: 3,   // devis raisonnable : 1re relance après 3 jours, puis tous les 4 jours
  reasonableRepeatDays: 4,
  willGetBackDays: 7,       // « je vais revenir » : on patiente une semaine
  bigQuoteDays: 30,         // gros devis non daté : 30 jours minimum (règle de Maxime)
  silentDays: 14,           // disparu : on retente après 2 semaines
  silentAfterFollowUps: 2,  // au bout de 2 relances sans réponse, le contact est « disparu »
  contractNoticeDays: 14,   // fin de contrat : prévenir 14 jours avant
  newLeadDays: 0,
};

const median = (arr) => { const s = [...arr].sort((a, b) => a - b); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

/**
 * Seuil « gros devis », auto-calibré sur l'historique de la PME (règle : « ça dépend de la taille de la PME »).
 * gros = au-dessus de `multiplier` × devis médian. Avant 3 devis, on prend une valeur par défaut.
 */
export function bigQuoteThreshold(quoteAmounts, settings = {}) {
  if (settings.manualThreshold) return { value: settings.manualThreshold, source: 'manuel' };
  const amounts = (quoteAmounts || []).filter((a) => a > 0);
  const mult = settings.thresholdMultiplier || 2;
  if (amounts.length < 3) return { value: settings.defaultThreshold || 1_000_000, source: 'défaut', sample: amounts.length };
  return { value: Math.round(median(amounts) * mult), source: 'auto', median: median(amounts), multiplier: mult, sample: amounts.length };
}

/** Calcule le réveil d'un contact. Retourne null si rien à relancer (perdu, client sans échéance…). */
export function computeWake(c, now = new Date(), opts = {}) {
  const R = { ...DEFAULT_RULES, ...(opts.rules || {}) };
  const threshold = opts.threshold ?? 1_000_000;
  const today = startOfDay(now);
  const lastIn = c.lastInboundAt ? new Date(c.lastInboundAt) : null;
  const lastOut = c.lastOutboundAt ? new Date(c.lastOutboundAt) : null;
  const lastContact = [lastIn, lastOut].filter(Boolean).sort((a, b) => b - a)[0] || (c.createdAt ? new Date(c.createdAt) : today);
  const theyWroteLast = lastIn && (!lastOut || lastIn > lastOut);
  const big = c.quoteAmount && c.quoteAmount > threshold;
  const amount = c.paymentDue?.amount || c.quoteAmount || null;
  const res = (level, wake, reason, extra = {}) => {
    let wakeDate = startOfDay(wake);
    let r = reason;
    if (c.snoozedUntil && startOfDay(c.snoozedUntil) > wakeDate) { wakeDate = startOfDay(c.snoozedUntil); r += ` · reporté au ${formatDay(wakeDate)}`; }
    if (c.cooldownUntil && startOfDay(c.cooldownUntil) > wakeDate) wakeDate = startOfDay(c.cooldownUntil);
    if (c.manualWake) { wakeDate = startOfDay(c.manualWake); r = `Date fixée par vous · ${reason}`; }
    const due = diffDays(today, wakeDate) >= 0;
    return { level, ...LEVELS[level], wakeDate, due, overdueDays: Math.max(0, diffDays(today, wakeDate)), reason: r, amount, big: !!big, theyWroteLast: !!theyWroteLast, lastContact, ...extra };
  };

  if (c.stage === 'perdu') return null;

  // Paiement attendu à une date = promesse datée.
  if (c.paymentDue && c.paymentDue.status !== 'paye' && c.paymentDue.dueDate) {
    const d = new Date(c.paymentDue.dueDate);
    return res(1, d, `Paiement de ${formatFCFA(c.paymentDue.amount)} attendu ${diffDays(d, today) === 0 ? "aujourd'hui" : 'le ' + formatDay(d)}`);
  }
  // Le contact a écrit en dernier et attend notre réponse : chaud, quel que soit le reste
  // — sauf si son contenu dit le contraire (« je vais revenir », promesse datée) : le contenu gagne.
  if (theyWroteLast && ['demande', 'accord', 'negociation', 'plainte', 'humain', 'neutre', 'paiement_fait', 'nouveau'].includes(c.lastIntent || 'nouveau')) {
    if (!(c.lastIntent === 'neutre' && c.stage === 'client')) {
      return res(2, lastIn, `Vous a écrit ${formatAgo(lastIn, now)}, sans réponse de votre part`);
    }
  }
  // Promesse datée du contact.
  if (c.promiseDate && c.lastIntent === 'promesse_datee') {
    const d = new Date(c.promiseDate);
    const pastDays = diffDays(today, d);
    return res(1, d, pastDays > 0 ? `Avait promis pour le ${formatDay(d)} (il y a ${pastDays} j)` : `A promis de revenir ${diffDays(d, today) === 0 ? "aujourd'hui" : 'le ' + formatDay(d)}`, { promise: true });
  }
  // Fin de contrat (client) : rappel avant l'échéance.
  if (c.contractEnd) {
    const end = new Date(c.contractEnd);
    if (diffDays(end, today) >= -30) return res(2, addDays(end, -R.contractNoticeDays), `Contrat qui se termine le ${formatDay(end)}`, { contract: true });
  }
  if (c.stage === 'client' || c.stage === 'gagne') return null;

  // « Je vais vous revenir » : on patiente ; gros devis → 30 jours minimum.
  if (c.lastIntent === 'revenir' && lastIn) {
    const days = big ? R.bigQuoteDays : R.willGetBackDays;
    return res(big ? 5 : 4, addDays(lastIn, days), `A dit qu'il reviendrait ${formatAgo(lastIn, now)}${big ? ' · gros devis, relance discrète' : ''}`);
  }
  // Disparu : plusieurs relances sans aucune réponse.
  const silent = lastOut && (!lastIn || lastOut > lastIn);
  if (silent && (c.followUpsWithoutReply || 0) >= R.silentAfterFollowUps && !big) {
    return res(6, addDays(lastOut, R.silentDays), `Aucune réponse après ${c.followUpsWithoutReply} relances`);
  }
  // Devis envoyé, sans réponse datée.
  if (c.quoteAmount && (c.stage === 'devis' || c.quoteSentAt)) {
    const sent = new Date(c.quoteSentAt || lastContact);
    if (big) return res(5, addDays(lastContact, R.bigQuoteDays), `Gros devis (${formatFCFA(c.quoteAmount)}) envoyé ${formatAgo(sent, now)} · on reste discret`);
    const base = (c.followUpsWithoutReply || 0) > 0 ? R.reasonableRepeatDays : R.reasonableQuoteDays;
    return res(3, addDays(lastContact, base), `Devis de ${formatFCFA(c.quoteAmount)} envoyé ${formatAgo(sent, now)}, sans réponse`, { ageDays: diffDays(today, sent) });
  }
  if (silent) return res(6, addDays(lastOut, (c.followUpsWithoutReply || 0) ? R.silentDays : 5), `Pas de réponse à votre dernier message (${formatAgo(lastOut, now)})`);
  if (theyWroteLast) return res(4, addDays(lastIn, R.willGetBackDays), `Dernier échange ${formatAgo(lastIn, now)}`);
  return res(6, addDays(lastContact, R.silentDays), 'Aucun échange récent');
}

/** Ordre du briefing : niveau, puis ancienneté / retard, puis « a répondu » en départage. */
export function compareWake(a, b) {
  if (a.wake.level !== b.wake.level) return a.wake.level - b.wake.level;
  if (a.wake.level === 3 && (a.wake.ageDays ?? 0) !== (b.wake.ageDays ?? 0)) return (b.wake.ageDays ?? 0) - (a.wake.ageDays ?? 0);
  if (a.wake.overdueDays !== b.wake.overdueDays) return b.wake.overdueDays - a.wake.overdueDays;
  if (a.wake.theyWroteLast !== b.wake.theyWroteLast) return a.wake.theyWroteLast ? -1 : 1;
  return (b.wake.amount || 0) - (a.wake.amount || 0);
}

/** Message de relance proposé, poli et adapté au niveau (gros devis = ton discret). */
export function suggestFollowUp(c, wake, business = {}) {
  const civ = c.name ? c.name.split(' ')[0] : '';
  const hello = `Bonjour ${c.name || ''}`.trim() + ', ';
  const me = business.ownerName ? ` ${business.ownerName}` : '';
  const amt = c.quoteAmount ? formatFCFA(c.quoteAmount) : null;
  switch (wake?.key) {
    case 'promesse':
      if (c.paymentDue) return `${hello}j'espère que vous allez bien. Je me permets de vous rappeler le règlement de ${formatFCFA(c.paymentDue.amount)} prévu ${wake.overdueDays ? 'le ' + formatDay(c.paymentDue.dueDate) : "aujourd'hui"}. Je peux vous envoyer le lien de paiement MoMo ou Orange Money si c'est plus simple.`;
      return `${hello}j'espère que vous allez bien. Comme convenu, je reviens vers vous${amt ? ` au sujet du devis de ${amt}` : ''}. Est-ce que vous avez pu avancer de votre côté ?`;
    case 'attend':
      if (wake.contract) return `${hello}votre contrat avec ${business.name || 'nous'} arrive à son terme le ${formatDay(c.contractEnd)}. Souhaitez-vous qu'on prépare le renouvellement ?`;
      return `${hello}merci pour votre message. Je reviens vers vous tout de suite${me ? ',' + me : ''}.`;
    case 'devis':
      return `${hello}j'espère que vous allez bien. Avez-vous eu le temps de regarder le devis de ${amt} ? Je reste disponible si vous avez des questions.`;
    case 'reviendra':
      return `${hello}j'espère que tout va bien de votre côté. Je prends simplement de vos nouvelles, sans vous presser. Avez-vous pu y réfléchir ?`;
    case 'gros_devis':
      return `${hello}j'espère que vous allez bien. Je reste à votre disposition pour toute question sur notre proposition, quand le moment sera venu pour vous.`;
    case 'disparu':
      return `${hello}je me permets de revenir vers vous une dernière fois. Si ce n'est plus d'actualité, pas de souci, dites-le-moi simplement. Belle journée !`;
    default:
      return `${hello}j'espère que vous allez bien.`;
  }
}
