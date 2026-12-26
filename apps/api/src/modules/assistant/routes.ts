import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { badRequest } from '../../lib/errors.js';
import { requireSession, sessionOf } from '../../plugins/auth.js';
import { ACCEPTED_FILES } from '../knowledge/extract.js';
import type { KnowledgeService } from '../knowledge/service.js';
import type { AssistantService } from './service.js';

const idParam = z.object({ id: z.string().uuid() });
const settingsBody = z.object({
  provider: z.string().min(1),
  baseUrl: z.string().max(300).optional(),
  model: z.string().min(1).max(200),
  apiKey: z.string().max(500).optional(),
});
const chatBody = z.object({
  messages: z
    .array(z.object({ role: z.enum(['user', 'assistant']), content: z.string().min(1).max(4000) }))
    .min(1)
    .max(40),
});

export function assistantRoutes(app: FastifyInstance, assistant: AssistantService, knowledge: KnowledgeService) {
  app.register(async (r) => {
    r.addHook('preHandler', requireSession);
    const org = (req: Parameters<typeof sessionOf>[0]) => sessionOf(req).organization.id;

    r.get('/api/assistant/providers', async () => ({ providers: assistant.providers(), acceptedFiles: ACCEPTED_FILES }));
    r.get('/api/assistant/settings', async (req) => assistant.settings(org(req)));
    r.put('/api/assistant/settings', async (req) => assistant.saveSettings(org(req), settingsBody.parse(req.body)));
    r.post('/api/assistant/models', { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, async (req) =>
      assistant.models(org(req), settingsBody.omit({ model: true }).parse(req.body)),
    );
    r.patch('/api/assistant/profile', async (req) =>
      assistant.updateProfile(
        org(req),
        z.object({ assistantName: z.string().max(60).optional(), assistantInstructions: z.string().max(8000).optional() }).parse(req.body),
      ),
    );
    r.post('/api/assistant/chat', { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } }, async (req) =>
      assistant.reply(org(req), chatBody.parse(req.body).messages),
    );

    r.get('/api/knowledge', async (req) => knowledge.list(org(req)));
    r.get('/api/knowledge/:id', async (req) => knowledge.preview(org(req), idParam.parse(req.params).id));
    r.post('/api/knowledge/text', async (req, reply) => {
      const body = z.object({ title: z.string().max(120).default(''), text: z.string().min(1).max(400_000) }).parse(req.body);
      reply.code(201);
      return knowledge.addText(org(req), body.title, body.text);
    });
    r.post('/api/knowledge/files', async (req, reply) => {
      const file = await req.file();
      if (!file) throw badRequest('Aucun fichier reçu');
      const buffer = await file.toBuffer();
      reply.code(201);
      return knowledge.addFile(org(req), { filename: file.filename, mimeType: file.mimetype, buffer });
    });
    r.delete('/api/knowledge/:id', async (req, reply) => {
      await knowledge.remove(org(req), idParam.parse(req.params).id);
      reply.code(204);
    });
  });
}
