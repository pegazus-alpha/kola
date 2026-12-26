/** Envoi des messages WhatsApp d'une organisation. */
export interface SendResult {
  ok: boolean;
  error?: string;
}

export interface MessageGateway {
  send(organizationId: string, phone: string, text: string): Promise<SendResult>;
  /** Le numéro de l'entreprise est-il relié en ce moment ? */
  isConnected(organizationId: string): boolean;
}

/** Passerelle par défaut tant qu'aucun numéro n'est connecté : le message est gardé, marqué non remis. */
export const disconnectedGateway: MessageGateway = {
  async send() {
    return { ok: false, error: 'WhatsApp non connecté' };
  },
  isConnected: () => false,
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
    isConnected: () => true,
  };
}
