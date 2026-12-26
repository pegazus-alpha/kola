import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { requireSession, sessionOf } from '../../plugins/auth.js';
import type { OwnerService } from './service.js';

export function ownerRoutes(app: FastifyInstance, owner: OwnerService) {
  app.register(async (r) => {
    r.addHook('preHandler', requireSession);
    const org = (req: Parameters<typeof sessionOf>[0]) => sessionOf(req).organization.id;
    r.post('/api/owner/ask', { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } }, async (req) =>
      owner.ask(org(req), z.object({ question: z.string().trim().min(1).max(500) }).parse(req.body).question),
    );
    r.get('/api/owner/report', async (req) => owner.report(org(req)));
  });
}
