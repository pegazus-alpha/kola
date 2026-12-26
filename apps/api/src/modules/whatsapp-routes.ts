import type { FastifyInstance } from 'fastify';
import { requireSession, sessionOf } from '../plugins/auth.js';
import type { WhatsAppManager } from '../whatsapp/manager.js';

export function whatsappRoutes(app: FastifyInstance, manager: WhatsAppManager) {
  app.register(async (r) => {
    r.addHook('preHandler', requireSession);
    const org = (req: Parameters<typeof sessionOf>[0]) => sessionOf(req).organization.id;
    r.get('/api/whatsapp', async (req) => manager.status(org(req)));
    // L'entreprise relie son numéro sans choisir de bibliothèque : c'est l'administrateur qui décide.
    r.post('/api/whatsapp/connect', async (req) => manager.connect(org(req)));
    r.post('/api/whatsapp/disconnect', async (req) => manager.disconnect(org(req)));
  });
}
