// Lecture de l'intention d'un message entrant, par règles (français courant au Cameroun).
// Sert de repli quand aucun modèle d'IA n'est configuré, et de garde-fou rapide.
// Principe : le contenu du message décide de la priorité ; le simple fait d'avoir répondu ne sert qu'à départager.
import { normalize, parseFrenchDate } from './dates.js';
import { parseAmount } from './amounts.js';

export const INTENTS = {
  promesse_datee: 'Promesse datée',
  demande: 'Demande',
  accord: 'Accord',
  paiement_fait: 'Paiement annoncé',
  revenir: 'Va revenir',
  negociation: 'Négociation',
  plainte: 'Réclamation',
  humain: 'Veut parler à quelqu\u2019un',
  pas_interesse: 'Pas intéressé',
  neutre: 'Neutre',
} as const;

export type Intent = keyof typeof INTENTS;

export interface MessageAnalysis {
  intent: Intent;
  label: string;
  date: Date | null;
  dateText: string | null;
  amount: number | null;
  confidence: number;
}

const P: Record<string, RegExp> = {
  humain:
    /(parler (a|avec|au|a un|a une) ?(quelqu'un|quelqu un|une personne|un humain|le responsable|le patron|le gerant|le directeur|responsable|patron|gerant|directeur|boss|votre (patron|responsable|chef))|un humain|une vraie personne|appelez[- ]moi|rappelez[- ]moi|vous pouvez m'appeler|passez[- ]moi (le|la))/,
  plainte:
    /(pas (du tout )?(content|satisfait)|decu|arnaque|rembours|inacceptable|scandale|toujours pas (recu|livre)|jamais (recu|livre)|probleme avec|mauvaise qualite|casse|abime|en retard|vous m'avez (menti|trompe))/,
  paiement_fait:
    /(j'ai (deja )?(paye|regle|envoye l'argent|fait le (depot|transfert|virement|paiement))|paiement (effectue|fait|envoye)|c'est paye|transfert (fait|effectue)|depot (fait|effectue)|je viens de payer|argent envoye)/,
  pas_interesse:
    /(pas interesse|ne m'interesse (pas|plus)|non merci|laissez tomber|on a deja (un|une|trouve)|j'ai deja (trouve|pris)|pas besoin|annulez|on annule|je ne suis plus interesse|ne me contactez plus|stop)/,
  negociation:
    /(reduction|remise|rabais|trop cher|c'est cher|dernier prix|moins cher|geste commercial|discuter le prix|negoci|baisser (le prix|un peu)|faites un effort|prix d'ami)/,
  accord:
    /(c'est bon pour (moi|nous)|on valide|je valide|nous validons|je prends|on prend|je confirme la commande|je commande|on y va|marche conclu|d'accord pour (le|la|ce) (devis|offre|prix|proposition)|ok pour (le|la) (devis|commande|offre)|deal|banco|on fait comme ca|je suis partant)/,
  revenir:
    /(je (vais )?(vous |te )?(revien(s|drai|dre)|revenir)|je reviens vers vous|je vous tiens (au courant|informe)|je (vais )?reflechi|laissez[- ]moi (voir|reflechir|le temps)|je vais voir|on verra|je vais en parler|je dois en parler|je vous fais signe|pas pour (le moment|maintenant)|plus tard|je vous redis|je vous recontacte|je vous rappelle|je te rappelle|je vous dirai)/,
  engagement:
    /(je (vous |te )?(rappelle|rappellerai|recontacte|paie|paye|payerai|passe|passerai|confirme|confirmerai|valide|validerai|envoie|enverrai|vire|virerai|depose|deposerai|reviens|reviendrai|redis|dirai)|on se (voit|parle|rappelle|retrouve)|on fait (le point|ca)|je serai (la|disponible)|rendez-vous|rdv|livr(ez|er|aison)|je (pourrai|pourrais) (payer|passer|regler)|paiement)/,
  demande:
    /(\?|combien|prix|tarif|cout|disponible|dispo|en stock|devis|catalogue|livraison|vous faites|vous avez|je voudrais|je souhaite|je cherche|j'aimerais|est-ce que|c'est possible|interess|infos?|renseignement|adresse|horaires?|ouvert)/,
};

/** Classe un message entrant. */
export function classifyMessage(text: string, now: Date = new Date()): MessageAnalysis {
  const t = ' ' + normalize(text) + ' ';
  const date = parseFrenchDate(text, now);
  const amount = parseAmount(text);
  const is = (k: string) => P[k]!.test(t);
  const out = (intent: Intent, confidence: number): MessageAnalysis => ({
    intent,
    label: INTENTS[intent],
    date: date?.date ?? null,
    dateText: date?.match ?? null,
    amount,
    confidence,
  });

  if (is('humain')) return out('humain', 0.9);
  if (is('plainte')) return out('plainte', 0.85);
  if (is('paiement_fait')) return out('paiement_fait', 0.85);
  if (is('pas_interesse') && !is('revenir')) return out('pas_interesse', 0.8);
  // Une date et un engagement (« je vous rappelle lundi », « je paie le 15 ») : promesse datée, la plus prioritaire.
  if (date && (is('engagement') || is('revenir') || is('accord'))) return out('promesse_datee', 0.85);
  if (is('negociation')) return out('negociation', 0.8);
  if (is('accord')) return out('accord', 0.8);
  if (is('revenir')) return out('revenir', 0.8);
  if (is('demande')) return out('demande', 0.7);
  if (date) return out('promesse_datee', 0.55);
  return out('neutre', 0.4);
}
