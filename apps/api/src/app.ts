import Fastify, { type FastifyInstance } from 'fastify';
import cookie from '@fastify/cookie';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import multipart from '@fastify/multipart';
import fastifyStatic from '@fastify/static';
import { ZodError } from 'zod';
import type { AppContext } from './context.js';
import { AppError } from './lib/errors.js';
import { assistantRoutes } from './modules/assistant/routes.js';
import { createAssistantService } from './modules/assistant/service.js';
import { createAgent } from './modules/agent/service.js';
import { ownerRoutes } from './modules/owner/routes.js';
import { demoRoutes } from './modules/demo-routes.js';
import { createOwnerService } from './modules/owner/service.js';
import { createScheduler, type Scheduler } from './modules/scheduler.js';
import { authRoutes } from './modules/auth/routes.js';
import { createAuthService } from './modules/auth/service.js';
import { contactsRoutes } from './modules/contacts/routes.js';
import { createContactsService } from './modules/contacts/service.js';
import { createKnowledgeService } from './modules/knowledge/service.js';
import { organizationRoutes } from './modules/organization/routes.js';
import { whatsappRoutes } from './modules/whatsapp-routes.js';
import { adminRoutes } from './modules/admin-routes.js';
import { sessionHook } from './plugins/auth.js';
import type { WhatsAppManager } from './whatsapp/manager.js';

export async function buildApp(ctx: AppContext, options: { whatsapp?: WhatsAppManager } = {}): Promise<FastifyInstance> {
  const app = Fastify({
    logger: ctx.config.NODE_ENV === 'test' ? false : { level: ctx.config.NODE_ENV === 'production' ? 'info' : 'warn' },
    trustProxy: true,
  });

  await app.register(helmet, { contentSecurityPolicy: false });
  await app.register(cookie);
  await app.register(rateLimit, { global: false });
  await app.register(multipart, { limits: { fileSize: ctx.config.MAX_UPLOAD_MB * 1024 * 1024, files: 1 } });

  const auth = createAuthService(ctx);
  const contacts = createContactsService(ctx);
  const knowledge = createKnowledgeService(ctx);
  const assistant = createAssistantService(ctx, knowledge);
  const owner = createOwnerService(ctx, contacts, assistant);
  const log = (m: string, e?: unknown) => app.log.error({ err: e }, m);
  const agent = createAgent(ctx, contacts, assistant, owner, log);
  app.decorate('scheduler', createScheduler(ctx, contacts, owner, log));
  options.whatsapp?.onMessage(async (orgId, message) => void (await agent.handleIncoming(orgId, message)));
  demoRoutes(app, agent, contacts);
  app.decorateRequest('session', null);
  app.addHook('onRequest', sessionHook(auth));

  app.setErrorHandler((error, req, reply) => {
    if (error instanceof ZodError) {
      return reply.code(400).send({ error: 'validation', message: error.issues[0]?.message ?? 'Données invalides', issues: error.issues });
    }
    if (error instanceof AppError) return reply.code(error.statusCode).send({ error: error.code, message: error.message });
    const status = (error as { statusCode?: number }).statusCode;
    if (status && status < 500) return reply.code(status).send({ error: 'request', message: (error as Error).message });
    req.log.error(error);
    return reply.code(500).send({ error: 'internal', message: 'Erreur interne' });
  });

  app.get('/api/health', async () => ({ ok: true }));
  authRoutes(app, auth, ctx);
  contactsRoutes(app, contacts);
  organizationRoutes(app, ctx);
  assistantRoutes(app, assistant, knowledge);
  ownerRoutes(app, owner);
  if (options.whatsapp) {
    whatsappRoutes(app, options.whatsapp);
    adminRoutes(app, ctx, options.whatsapp);
  }

  // En production, le même serveur sert l'app web compilée.
  if (ctx.config.WEB_DIST) {
    await app.register(fastifyStatic, { root: ctx.config.WEB_DIST, wildcard: false });
    app.setNotFoundHandler((req, reply) =>
      req.url.startsWith('/api/') ? reply.code(404).send({ error: 'not_found', message: 'Route inconnue' }) : reply.sendFile('index.html'),
    );
  }
  return app;
}

declare module 'fastify' {
  interface FastifyInstance {
    /** Rapport du lundi et relances automatiques : main.ts le lance toutes les 5 minutes. */
    scheduler: Scheduler;
  }
}
