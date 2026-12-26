// L'agent : chaque message WhatsApp reçu met la fiche à jour, puis l'assistant répond ou passe la main.
import { formatOwnerAnswer, formatPhone, normalizePhone } from '@kola/core';
import type { ChatMessage } from '../../ai/client.js';
import type { AppContext } from '../../context.js';
import type { IncomingMessage } from '../../whatsapp/driver.js';
import type { AssistantService } from '../assistant/service.js';
import type { ContactsService } from '../contacts/service.js';
import type { OwnerService } from '../owner/service.js';

export function createAgent(
  ctx: AppContext,
  contacts: ContactsService,
  assistant: AssistantService,
  owner: OwnerService,
  log: (m: string, e?: unknown) => void,
) {
  /** Les messages d'un même client sont traités l'un après l'autre, dans l'ordre d'arrivée. */
  const queues = new Map<string, Promise<void>>();

  async function process(orgId: string, msg: IncomingMessage) {
    // Le propriétaire écrit à son propre numéro Kola : c'est une question pour son assistant, pas un client.
    const org = await contacts.organization(orgId);
    const ownerPhone = normalizePhone(org.ownerPhone);
    if (ownerPhone && normalizePhone(msg.phone) === ownerPhone) {
      const answer = await owner.ask(orgId, msg.text);
      await ctx.gateway.send(orgId, ownerPhone, formatOwnerAnswer(answer, ctx.config.APP_URL));
      return;
    }
    const { contact } = await contacts.receive(orgId, { phone: msg.phone, name: msg.name, body: msg.text });
    if (contact.handoff) return; // un humain a la main : l'agent se tait
    if (!org.settings.autoReply || !(await assistant.isConfigured(orgId))) return;

    const history: ChatMessage[] = (await contacts.history(orgId, contact.id)).map((m) => ({
      role: m.direction === 'in' ? 'user' : 'assistant',
      content: m.body,
    }));
    let reply;
    try {
      reply = await assistant.reply(orgId, history);
    } catch (e) {
      log(`Réponse automatique impossible (${orgId})`, e);
      await contacts.handOff(orgId, contact.id, 'L’assistant n’a pas pu répondre');
      return;
    }
    if (reply.profile) await contacts.enrich(orgId, contact.id, reply.profile);
    if (reply.text) await contacts.send(orgId, contact.id, reply.text, 'agent');
    if (reply.handoff) {
      await contacts.handOff(orgId, contact.id, 'Le client a besoin de vous');
      const who = contact.name || formatPhone(contact.phone);
      const link = `${ctx.config.APP_URL.replace(/\/$/, '')}/conversations/${contact.id}`;
      if (ownerPhone)
        await ctx.gateway.send(orgId, ownerPhone, `Kola : ${who} a besoin de vous.\nSon message : « ${msg.text.slice(0, 200)} »\n${link}`);
    }
  }

  return {
    handleIncoming(orgId: string, msg: IncomingMessage): Promise<void> {
      const key = `${orgId}:${msg.phone}`;
      const next = (queues.get(key) ?? Promise.resolve()).then(() => process(orgId, msg)).catch((e) => log('Message entrant non traité', e));
      queues.set(key, next);
      void next.finally(() => queues.get(key) === next && queues.delete(key));
      return next;
    },
  };
}

export type Agent = ReturnType<typeof createAgent>;
