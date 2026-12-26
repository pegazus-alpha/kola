// Mise à jour d'une fiche client après chaque message.
// Fonctions pures : elles reçoivent l'état d'un contact et rendent les champs à modifier.
import { addDays, diffDays, isoDay } from './dates.js';
import { parseAmount } from './amounts.js';
import type { MessageAnalysis } from './intent.js';
import type { ContactSnapshot, Stage } from './engine.js';

export type Author = 'client' | 'humain' | 'agent' | 'relance';

export interface Handoff {
  reason: string;
  at: string;
  by: 'agent' | 'humain';
  answered?: boolean;
}

/** Fiche telle que la base la garde (champs utiles aux transitions). */
export interface ContactState extends ContactSnapshot {
  stage: Stage;
  handoff?: Handoff | null;
  lastSeenAt?: string | null;
}

export type ContactPatch = Partial<Omit<ContactState, 'paymentDue'>> & { paymentDue?: ContactState['paymentDue'] };

const QUOTE_WORDS = /(devis|total|montant|facture|proforma|offre|cout|coût)/i;
const REOPENS_SNOOZE = new Set(['demande', 'accord', 'negociation', 'plainte', 'humain', 'promesse_datee']);

/** Message reçu du client. Le contenu décide ; un simple « ok, merci » ne change pas la priorité. */
export function applyInbound(c: ContactState, analysis: MessageAnalysis, now: Date, isNew: boolean): ContactPatch {
  const p: ContactPatch = { lastSeenAt: now.toISOString() };
  const { intent } = analysis;
  if (intent !== 'neutre' || isNew || c.lastIntent === 'nouveau') {
    p.lastInboundAt = now.toISOString();
    p.lastIntent = intent === 'neutre' && isNew ? 'nouveau' : intent;
    p.followUpsWithoutReply = 0;
    p.cooldownUntil = null;
  }
  if (intent === 'promesse_datee' && analysis.date) p.promiseDate = isoDay(analysis.date);

  let stage = c.stage;
  if (intent === 'pas_interesse') stage = 'perdu';
  else if (intent === 'accord' && stage !== 'client') stage = 'gagne';
  else if ((intent === 'demande' || intent === 'negociation') && stage === 'nouveau') stage = 'discussion';
  else if (stage === 'perdu') stage = 'discussion';
  if (stage !== c.stage) p.stage = stage;

  if (c.snoozedUntil && REOPENS_SNOOZE.has(intent)) p.snoozedUntil = null;
  // Un humain a la main : la conversation redevient « à reprendre ».
  if (c.handoff?.answered) p.handoff = { ...c.handoff, answered: false };
  return p;
}

/** Message envoyé au client (par le vendeur, l'agent ou une relance). */
export function applyOutbound(c: ContactState, text: string, by: Author, now: Date): ContactPatch {
  const p: ContactPatch = { lastOutboundAt: now.toISOString() };
  if (by !== 'agent') {
    const silentSince = !c.lastInboundAt || (!!c.lastOutboundAt && new Date(c.lastOutboundAt) > new Date(c.lastInboundAt));
    if (silentSince && c.lastOutboundAt) p.followUpsWithoutReply = (c.followUpsWithoutReply ?? 0) + 1;
    // Un devis chiffré envoyé à la main devient le devis du contact.
    const amount = QUOTE_WORDS.test(text) ? parseAmount(text) : null;
    if (amount) {
      p.quoteAmount = amount;
      p.quoteSentAt = now.toISOString();
      p.followUpsWithoutReply = 0;
      if (c.stage === 'nouveau' || c.stage === 'discussion') p.stage = 'devis';
    }
    if (c.promiseDate && diffDays(now, c.promiseDate) >= 0) {
      p.promiseDate = null;
      p.lastIntent = null;
    }
    p.snoozedUntil = null;
    p.manualWake = null;
    p.cooldownUntil = isoDay(addDays(now, 3));
    if (c.handoff) p.handoff = { ...c.handoff, answered: true };
  } else if (c.lastIntent === 'nouveau') {
    p.lastIntent = 'demande';
  }
  return p;
}

/** Correction à la main d'une fiche : un montant saisi devient un devis envoyé. */
export function applyManualEdit(c: ContactState, patch: ContactPatch, now: Date): ContactPatch {
  const p: ContactPatch = { ...patch };
  if (patch.quoteAmount && !c.quoteSentAt) {
    p.quoteSentAt = now.toISOString();
    const stage = patch.stage ?? c.stage;
    if (stage === 'nouveau' || stage === 'discussion') p.stage = 'devis';
  }
  if (patch.promiseDate) p.lastIntent = 'promesse_datee';
  return p;
}
