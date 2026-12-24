// Kola — liens de paiement MTN MoMo / Orange Money.
// Le MVP fournit un fournisseur « manuel » (lien vers une page Kola qui affiche le numéro marchand
// et la référence, confirmation par la PME) et une interface pour brancher un agrégateur de paiement
// (à choisir et vérifier : CinetPay, Notch Pay, Campay…) sans toucher au reste du code.
export const OPERATORS = { mtn: 'MTN MoMo', orange: 'Orange Money' };

let seq = 0;
export function makeRef(prefix = 'KOLA') {
  seq = (seq + 1) % 1000;
  return `${prefix}-${Date.now().toString(36).toUpperCase()}${String(seq).padStart(3, '0')}`;
}

/** Fournisseur par défaut : pas d'agrégateur, la PME confirme la réception à la main. */
export class ManualPaymentProvider {
  constructor({ baseUrl = '', merchant = {} } = {}) { this.baseUrl = baseUrl; this.merchant = merchant; this.name = 'manuel'; }
  async createLink({ amount, operator = 'mtn', contactId, label }) {
    const ref = makeRef();
    return {
      id: ref, ref, amount, operator, contactId, label: label || 'Règlement',
      url: `${this.baseUrl}/pay/${ref}`,
      merchantNumber: operator === 'orange' ? this.merchant.orangeNumber : this.merchant.mtnNumber,
      status: 'en_attente', createdAt: new Date().toISOString(), provider: this.name,
    };
  }
}

/** Gabarit pour un agrégateur : implémenter createLink() et parseWebhook(). */
export class AggregatorPaymentProvider {
  constructor(config) { this.config = config; this.name = config?.name || 'agregateur'; }
  async createLink() { throw new Error('Agrégateur de paiement non configuré : renseignez ses identifiants dans .env (voir README).'); }
  parseWebhook() { throw new Error('Agrégateur de paiement non configuré.'); }
}

export function paymentMessage(link, business = {}) {
  const op = OPERATORS[link.operator] || 'Mobile Money';
  const n = link.amount.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  let msg = `Voici le lien pour régler ${n} F par ${op} : ${link.url}\nRéférence : ${link.ref}`;
  if (link.merchantNumber) msg += `\nNuméro ${op} : ${link.merchantNumber}${business.name ? ' (' + business.name + ')' : ''}`;
  return msg;
}
