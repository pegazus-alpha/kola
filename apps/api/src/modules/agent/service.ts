// L'agent : chaque message WhatsApp reçu met la fiche à jour, puis l'assistant répond ou passe la main.
// Il ne laisse jamais un client sans réponse en silence : sans IA, en cas de panne ou sur un sujet réservé
// au vendeur (paiement, rendez-vous…), il prévient le client poliment et alerte le propriétaire.
import { detectHandoffTopic, formatOwnerAnswer, formatPhone, HANDOFF_TOPICS, holdingMessage, normalizePhone, type HandoffTopicId } from '@kola/core';
import type { ChatMessage } from '../../ai/client.js';
import type { AppContext } from '../../context.js';
import { orgSettings } from '../../db/schema.js';
import type { IncomingMessage } from '../../whatsapp/driver.js';
import type { AssistantService } from '../assistant/service.js';
import type { ContactsService } from '../contacts/service.js';
import type { ContactView } from '../contacts/view.js';
import type { OwnerService } from '../owner/service.js';

export interface IncomingOptions {
  /** Message écrit dans le mode démonstration : rien ne part sur WhatsApp, le propriétaire n'est pas alerté. */
  demo?: boolean;
}

export function createAgent(
  ctx: AppContext,
  contacts: ContactsService,
  assistant: AssistantService,
  owner: OwnerService,
  log: (m: string, e?: unknown) => void,
) {
  /** Les messages d'un même client sont traités l'un après l'autre, dans l'ordre d'arrivée. */
  const queues = new Map<string, Promise<unknown>>();

  async function process(orgId: string, msg: IncomingMessage, o: IncomingOptions): Promise<ContactView | null> {
    const org = await contacts.organization(orgId);
    const settings = orgSettings(org);
    const ownerPhone = normalizePhone(org.ownerPhone);

    // Le propriétaire écrit depuis son numéro : c'est une question pour son assistant, pas un client.
    if (!o.demo && ownerPhone && normalizePhone(msg.phone) === ownerPhone) {
      const answer = await owner.ask(orgId, msg.text);
      await ctx.gateway.send(orgId, ownerPhone, formatOwnerAnswer(answer, ctx.config.APP_URL));
      return null;
    }

    let { contact } = await contacts.receive(orgId, { phone: msg.phone, name: msg.name, body: msg.text, demo: o.demo });
    if (contact.handoff || !settings.autoReply) return contact; // un humain a la main, ou les réponses automatiques sont coupées

    /** Le vendeur prend le relais : le client est prévenu, le propriétaire alerté. */
    async function handOver(topic: HandoffTopicId | 'autre', reason: string, clientText?: string) {
      const sent = await contacts.send(orgId, contact.id, clientText || holdingMessage(topic, org.ownerName), 'agent');
      contact = await contacts.handOff(orgId, contact.id, reason).then(() => sent.contact);
      if (!o.demo && ownerPhone) {
        const who = contact.name || formatPhone(contact.phone);
        const link = `${ctx.config.APP_URL.replace(/\/$/, '')}/conversations/${contact.id}`;
        const alert = await ctx.gateway.send(
          orgId,
          ownerPhone,
          `Kola : ${who} a besoin de vous (${reason.toLowerCase()}).\nSon message : « ${msg.text.slice(0, 200)} »\n${link}`,
        );
        if (!alert.ok) log(`Alerte au propriétaire non envoyée (${orgId})`, alert.error);
      }
    }

    const topic = detectHandoffTopic(msg.text, settings.handoff);
    if (topic) {
      await handOver(topic, HANDOFF_TOPICS[topic].label);
      return contacts.get(orgId, contact.id).then((r) => r.contact);
    }
    if (!(await assistant.isConfigured(orgId))) {
      await handOver('autre', 'Aucun modèle d’IA n’est prêt');
      return contacts.get(orgId, contact.id).then((r) => r.contact);
    }

    const history: ChatMessage[] = (await contacts.history(orgId, contact.id)).map((m) => ({
      role: m.direction === 'in' ? 'user' : 'assistant',
      content: m.body,
    }));
    let reply;
    try {
      reply = await assistant.reply(orgId, history);
    } catch (e) {
      log(`Réponse automatique impossible (${orgId})`, e);
      await handOver('autre', 'L’assistant n’a pas pu répondre');
      return contacts.get(orgId, contact.id).then((r) => r.contact);
    }
    if (reply.profile) await contacts.enrich(orgId, contact.id, reply.profile);
    if (reply.handoff) await handOver('autre', 'Question à traiter par vous', reply.text);
    else if (reply.text) await contacts.send(orgId, contact.id, reply.text, 'agent');
    return contacts.get(orgId, contact.id).then((r) => r.contact);
  }

  return {
    /** Rend la fiche du client à jour, ou null quand c'était le propriétaire qui écrivait. */
    handleIncoming(orgId: string, msg: IncomingMessage, o: IncomingOptions = {}): Promise<ContactView | null> {
      const key = `${orgId}:${msg.phone}`;
      const next = (queues.get(key) ?? Promise.resolve()).catch(() => undefined).then(() => process(orgId, msg, o));
      queues.set(key, next);
      void next.catch((e) => log('Message entrant non traité', e)).finally(() => queues.get(key) === next && queues.delete(key));
      return next;
    },
  };
}

export type Agent = ReturnType<typeof createAgent>;
