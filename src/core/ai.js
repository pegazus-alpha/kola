// Kola — fournisseur d'IA derrière une interface.
// MockAI : règles locales, aucune clé, aucun appel réseau (utilisé tant que Maxime n'a pas fourni de clé).
// Pour brancher un vrai modèle : implémenter la même interface { classify, reply } (voir README).
import { classifyMessage } from './intent.js';
import { formatFCFA } from './amounts.js';
import { normalize, formatDay } from './dates.js';

export class MockAI {
  constructor() { this.name = 'simulée (règles locales)'; }
  async classify(text, { now } = {}) { return classifyMessage(text, now); }

  /** Rédige la réponse de l'agent. Retourne { text, confidence, handoff?, reason? }. */
  async reply({ text, analysis, contact, business, now }) {
    const t = normalize(text);
    const first = contact?.name ? contact.name.split(' ')[0] : '';
    const hi = contact?.isNew ? `Bonjour${first ? ' ' + first : ''}, merci de contacter ${business.name || 'notre entreprise'} ! ` : '';
    const catalog = business.catalog || [];

    switch (analysis.intent) {
      case 'promesse_datee':
        return { text: `${hi}C'est noté, je reviens vers vous ${analysis.date ? 'le ' + formatDay(analysis.date) : 'à la date convenue'}. Merci !`, confidence: 0.9 };
      case 'revenir':
        return { text: `${hi}Pas de souci, prenez le temps qu'il vous faut. Je reste disponible si vous avez des questions.`, confidence: 0.9 };
      case 'pas_interesse':
        return { text: `Merci de nous avoir répondu. N'hésitez pas à revenir vers nous si votre besoin évolue. Belle journée !`, confidence: 0.85 };
      case 'paiement_fait':
        return { text: `Merci beaucoup ! Je vérifie la réception et je vous confirme très vite.`, confidence: 0.8, notifyOwner: 'Paiement annoncé par le client : à vérifier' };
      case 'accord':
        return { text: `Excellent, merci pour votre confiance ! Je vous envoie le lien de paiement pour finaliser.`, confidence: 0.85, sendPaymentLink: true };
      case 'humain':
        return { handoff: true, reason: 'Le client demande à parler à quelqu\u2019un', text: `Bien sûr. Je transmets votre demande à ${business.ownerName || 'un responsable'}, qui vous répond personnellement très vite.`, confidence: 0.95 };
      case 'plainte':
        return { handoff: true, reason: 'Réclamation du client', text: `Je suis désolé pour ce désagrément. Je transmets tout de suite à ${business.ownerName || 'un responsable'} pour qu'il s'en occupe personnellement.`, confidence: 0.9 };
      case 'negociation':
        return { handoff: true, reason: 'Le client négocie le prix', text: `Je comprends. Je vois avec ${business.ownerName || 'le responsable'} ce qu'il est possible de faire et on revient vers vous rapidement.`, confidence: 0.85 };
      case 'demande': {
        // Cherche un article du catalogue cité dans le message.
        const hit = catalog.find((it) => normalize(it.name).split(' ').some((w) => w.length > 3 && t.includes(w)));
        if (hit && /(prix|combien|tarif|cout|coute)/.test(t)) {
          return { text: `${hi}${hit.name} : ${formatFCFA(hit.price)}${hit.unit ? ' ' + hit.unit : ''}. Souhaitez-vous un devis précis ou passer commande ?`, confidence: 0.85, quoteAmount: hit.price };
        }
        if (/(adresse|ou etes|ou se trouve|localis)/.test(t) && business.address) return { text: `${hi}Nous sommes à ${business.address}.${business.hours ? ' Horaires : ' + business.hours + '.' : ''}`, confidence: 0.9 };
        if (/(horaire|ouvert|ferme)/.test(t) && business.hours) return { text: `${hi}Nous sommes ouverts ${business.hours}.`, confidence: 0.9 };
        if (/(catalogue|vous faites|vous avez|produits|services)/.test(t) && catalog.length) {
          return { text: `${hi}Voici ce que nous proposons :\n${catalog.slice(0, 6).map((it) => `• ${it.name} : ${formatFCFA(it.price)}${it.unit ? ' ' + it.unit : ''}`).join('\n')}\nQu'est-ce qui vous intéresse ?`, confidence: 0.8 };
        }
        if (/devis/.test(t)) return { text: `${hi}Avec plaisir. Pouvez-vous me préciser votre besoin (quantités, délai, lieu de livraison) ? Je prépare le devis.`, confidence: 0.75 };
        // Question non couverte : on ne devine pas, on passe la main.
        return { handoff: true, reason: 'Question à laquelle l\u2019agent ne sait pas répondre', text: `${hi}Bonne question ! Je vérifie avec l'équipe et je vous réponds très vite.`, confidence: 0.4 };
      }
      default:
        if (contact?.isNew) return { text: `${hi}Comment pouvons-nous vous aider ?`, confidence: 0.7 };
        if (/^(ok|d'accord|merci|super|parfait|tres bien|ca marche)/.test(t)) return { text: null, confidence: 0.8 };
        return { handoff: true, reason: 'Message que l\u2019agent n\u2019a pas compris', text: null, confidence: 0.3 };
    }
  }
}

/** Gabarit pour un vrai modèle (clé fournie plus tard dans .env, jamais dans le code). */
export class RemoteAI {
  constructor({ name, apiKey, model, endpoint } = {}) { Object.assign(this, { name: name || 'distante', apiKey, model, endpoint }); this.fallback = new MockAI(); }
  async classify(text, ctx) { return this.fallback.classify(text, ctx); }
  async reply(args) {
    if (!this.apiKey) return this.fallback.reply(args);
    throw new Error('Fournisseur d\u2019IA distant à implémenter quand la clé sera disponible (voir README).');
  }
}

export function createAI(config = {}) {
  if (config.provider && config.provider !== 'mock' && config.apiKey) return new RemoteAI(config);
  return new MockAI();
}
