/** Envoi des messages WhatsApp d'une organisation. Le branchement Baileys ou whatsapp-web.js arrive en phase 3. */
export interface SendResult {
  ok: boolean;
  error?: string;
}

export interface MessageGateway {
  send(organizationId: string, phone: string, text: string): Promise<SendResult>;
}

/** Passerelle par défaut tant qu'aucun numéro n'est connecté : le message est gardé, marqué non remis. */
export const disconnectedGateway: MessageGateway = {
  async send() {
    return { ok: false, error: 'WhatsApp non connecté' };
  },
};

/** Passerelle de test et de démonstration : tout est considéré comme remis. */
export function memoryGateway(): MessageGateway & { sent: { organizationId: string; phone: string; text: string }[] } {
  const sent: { organizationId: string; phone: string; text: string }[] = [];
  return {
    sent,
    async send(organizationId, phone, text) {
      sent.push({ organizationId, phone, text });
      return { ok: true };
    },
  };
}
