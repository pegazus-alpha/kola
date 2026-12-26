import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { requireSession, sessionOf } from '../plugins/auth.js';
import { DRIVERS } from '../whatsapp/driver.js';
import type { WhatsAppManager } from '../whatsapp/manager.js';

export function whatsappRoutes(app: FastifyInstance, manager: WhatsAppManager, defaultDriver: string) {
  app.register(async (r) => {
    r.addHook('preHandler', requireSession);
    const org = (req: Parameters<typeof sessionOf>[0]) => sessionOf(req).organization.id;
    r.get('/api/whatsapp', async (req) => ({ ...manager.status(org(req)), defaultDriver }));
    r.post('/api/whatsapp/connect', async (req) => manager.connect(org(req), z.object({ driver: z.enum(DRIVERS) }).parse(req.body).driver));
    r.post('/api/whatsapp/disconnect', async (req) => manager.disconnect(org(req)));
  });
}
