// Sujets pour lesquels Kola passe la main au vendeur, sans laisser l'IA répondre seule.
// Au Cameroun, le paiement (OM, MoMo, virement, espèces, chèque) et les rendez-vous se règlent entre personnes.
import { normalize } from './dates.js';

export const HANDOFF_TOPICS = {
  paiement: {
    label: 'Paiement',
    pattern:
      /(\bpay(e|er|ez|ons|erai|ment)\b|\bpaie(ment|rai|s)?\b|\bregl(er|ement|e en|e par)\b|\bom\b|orange money|mobile money|\bmomo\b|mtn money|virement|(fait|faire|faites) (le|un) depot|depot (om|momo)|transfert d'argent|\bespeces\b|\bcash\b|\bcheque\b|acompte|\bfacture\b|recu de paiement|numero (om|momo|de paiement)|ou (envoyer|deposer) l'argent)/,
  },
  rendez_vous: {
    label: 'Rendez-vous',
    pattern:
      /(rendez[- ]?vous|\brdv\b|prendre (un )?rdv|vous recevez quand|je peux passer|passer (vous )?voir|visite|reserver|reservation|disponible (demain|lundi|mardi|mercredi|jeudi|vendredi|samedi|ce soir|cet apres-midi|a quelle heure)|a quelle heure (je peux|on peut))/,
  },
  reclamation: {
    label: 'Réclamation',
    pattern:
      /(pas (du tout )?(content|satisfait)|decu|arnaque|rembours|inacceptable|scandale|toujours pas (recu|livre)|jamais (recu|livre)|mauvaise qualite|casse|abime|vous m'avez (menti|trompe)|plainte)/,
  },
  negociation: {
    label: 'Négociation de prix',
    pattern:
      /(reduction|remise|rabais|trop cher|c'est cher|dernier prix|moins cher|geste commercial|negoci|baisser (le prix|un peu)|faites un effort|prix d'ami)/,
  },
  humain: {
    label: 'Demande à parler à quelqu’un',
    pattern:
      /(parler (a|avec|au) ?(quelqu'un|une personne|un humain|le responsable|le patron|le gerant|le directeur|responsable|patron|gerant|boss)|un humain|une vraie personne|appelez[- ]moi|rappelez[- ]moi)/,
  },
} as const;

export type HandoffTopicId = keyof typeof HANDOFF_TOPICS;

export interface HandoffRules {
  /** Sujets prévus, activés ou non par l'entreprise. */
  topics: Record<HandoffTopicId, boolean>;
  /** Cas ajoutés par l'entreprise, en clair ; l'IA les reçoit dans sa consigne. */
  custom: string[];
}

export const DEFAULT_HANDOFF_RULES: HandoffRules = {
  topics: { paiement: true, rendez_vous: true, reclamation: true, negociation: true, humain: true },
  custom: [],
};

/** Premier sujet activé que le message aborde, ou null. */
export function detectHandoffTopic(text: string, rules: HandoffRules = DEFAULT_HANDOFF_RULES): HandoffTopicId | null {
  const t = ` ${normalize(text)} `;
  for (const id of Object.keys(HANDOFF_TOPICS) as HandoffTopicId[]) {
    if (rules.topics[id] !== false && HANDOFF_TOPICS[id].pattern.test(t)) return id;
  }
  return null;
}

/** Message poli envoyé au client quand le vendeur prend le relais. */
export function holdingMessage(topic: HandoffTopicId | 'autre', ownerName: string): string {
  const who = ownerName.trim() || 'notre responsable';
  const about: Record<HandoffTopicId | 'autre', string> = {
    paiement: 'pour le paiement',
    rendez_vous: 'pour fixer le rendez-vous',
    reclamation: 'pour régler ce problème',
    negociation: 'pour le prix',
    humain: '',
    autre: '',
  };
  return `Merci pour votre message. Je transmets à ${who}, qui vous répond très vite${about[topic] ? ` ${about[topic]}` : ''}.`;
}

export const PAYMENT_METHODS = {
  om: 'Orange Money',
  momo: 'MTN MoMo',
  virement: 'Virement bancaire',
  especes: 'Espèces',
  cheque: 'Chèque',
} as const;

export type PaymentMethod = keyof typeof PAYMENT_METHODS;
