import type { FastifyInstance } from 'fastify';
import { PAYMENT_METHODS, type PaymentMethod } from '@kola/core';
import { z } from 'zod';
import { STAGES, type Stage } from '@kola/core';
import { requireSession, sessionOf } from '../../plugins/auth.js';
import type { ContactsService } from './service.js';

const stage = z.enum(Object.keys(STAGES) as [Stage, ...Stage[]]);
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date au format AAAA-MM-JJ');
const contactBody = z.object({
  name: z.string().max(120).optional(),
  phone: z.string().min(6).max(30).optional(),
  company: z.string().max(120).optional(),
  notes: z.string().max(5000).optional(),
  stage: stage.optional(),
  quoteAmount: z.number().int().positive().nullable().optional(),
  promiseDate: day.nullable().optional(),
  contractEnd: day.nullable().optional(),
});
const idParam = z.object({ id: z.string().uuid() });
const text = z.object({ body: z.string().trim().min(1).max(4000) });

export function contactsRoutes(app: FastifyInstance, contacts: ContactsService) {
  app.register(async (r) => {
    r.addHook('preHandler', requireSession);
    const org = (req: Parameters<typeof sessionOf>[0]) => sessionOf(req).organization.id;

    r.get('/api/conversations', async (req) => contacts.conversations(org(req)));
    r.get('/api/today', async (req) => contacts.today(org(req)));
    r.get('/api/contacts', async (req) => contacts.list(org(req)));
    r.post('/api/contacts', async (req, reply) => {
      const body = contactBody.extend({ phone: z.string().min(6).max(30) }).parse(req.body);
      reply.code(201);
      return contacts.create(org(req), body);
    });
    r.get('/api/contacts/:id', async (req) => contacts.get(org(req), idParam.parse(req.params).id));
    r.patch('/api/contacts/:id', async (req) => contacts.update(org(req), idParam.parse(req.params).id, contactBody.parse(req.body)));
    r.post('/api/contacts/:id/messages', async (req) => contacts.send(org(req), idParam.parse(req.params).id, text.parse(req.body).body));
    r.post('/api/contacts/:id/follow-up', async (req) =>
      contacts.followUp(org(req), idParam.parse(req.params).id, z.object({ body: z.string().max(4000).optional() }).parse(req.body ?? {}).body),
    );
    r.post('/api/contacts/:id/snooze', async (req) =>
      contacts.snooze(org(req), idParam.parse(req.params).id, z.object({ days: z.number().int().min(1).max(365) }).parse(req.body).days),
    );
    r.post('/api/contacts/:id/lost', async (req) => contacts.markLost(org(req), idParam.parse(req.params).id));
    r.post('/api/contacts/:id/takeover', async (req) => contacts.takeOver(org(req), idParam.parse(req.params).id));
    r.post('/api/contacts/:id/release', async (req) => contacts.release(org(req), idParam.parse(req.params).id));
    r.post('/api/contacts/:id/payment-expected', async (req) =>
      contacts.expectPayment(
        org(req),
        idParam.parse(req.params).id,
        z.object({ amount: z.number().int().positive(), dueDate: z.string().date() }).parse(req.body),
      ),
    );
    r.post('/api/contacts/:id/paid', async (req) =>
      contacts.markPaid(
        org(req),
        idParam.parse(req.params).id,
        z
          .object({ amount: z.number().int().positive(), method: z.enum(Object.keys(PAYMENT_METHODS) as [PaymentMethod, ...PaymentMethod[]]) })
          .parse(req.body),
      ),
    );
    r.get('/api/payments', async (req) => contacts.payments(org(req)));
  });
}
