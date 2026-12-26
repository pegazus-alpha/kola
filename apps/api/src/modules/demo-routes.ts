import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { orgSettings } from '../db/schema.js';
import { badRequest } from '../lib/errors.js';
import { requireSession, sessionOf } from '../plugins/auth.js';
import type { Agent } from './agent/service.js';
import type { ContactsService } from './contacts/service.js';

/** Mode démonstration : l'entreprise écrit comme un client et voit Kola travailler, sans rien envoyer sur WhatsApp. */
export function demoRoutes(app: FastifyInstance, agent: Agent, contacts: ContactsService) {
  app.register(async (r) => {
    r.addHook('preHandler', requireSession);
    r.post('/api/demo/client-message', { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } }, async (req) => {
      const orgId = sessionOf(req).organization.id;
      if (!orgSettings(await contacts.organization(orgId)).demoMode) throw badRequest('Activez d’abord le mode démonstration dans Réglages');
      const body = z
        .object({ phone: z.string().min(6).max(30), name: z.string().max(80).optional(), body: z.string().trim().min(1).max(2000) })
        .parse(req.body);
      const contact = await agent.handleIncoming(
        orgId,
        { phone: body.phone, name: body.name ?? '', text: body.body, at: new Date() },
        { demo: true },
      );
      if (!contact) throw badRequest('Ce numéro est celui du propriétaire : choisissez un autre numéro de client');
      return contact;
    });
  });
}
