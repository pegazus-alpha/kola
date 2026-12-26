import type { FastifyInstance } from 'fastify';
import { eq } from 'drizzle-orm';
import { formatFCFA } from '@kola/core';
import type { AppContext } from '../context.js';
import { organizations, payments } from '../db/schema.js';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Page publique ouverte par le client depuis le lien de paiement reçu sur WhatsApp. */
export function payPageRoutes(app: FastifyInstance, { db }: AppContext) {
  app.get<{ Params: { ref: string } }>('/pay/:ref', async (req, reply) => {
    const [row] = await db
      .select({ p: payments, org: organizations })
      .from(payments)
      .innerJoin(organizations, eq(organizations.id, payments.organizationId))
      .where(eq(payments.ref, req.params.ref));
    reply.type('text/html; charset=utf-8');
    if (!row) return reply.code(404).send(page('Lien introuvable', '<p>Ce lien de paiement n’existe pas ou a expiré.</p>'));
    const { p, org } = row;
    const operator = p.operator === 'orange' ? 'Orange Money' : 'MTN MoMo';
    const number = p.operator === 'orange' ? org.orangeNumber : org.mtnNumber;
    const body =
      p.status === 'paye'
        ? `<p class="ok">Paiement reçu. Merci.</p>`
        : `<p>Envoyez <b>${formatFCFA(p.amount)}</b> par ${operator}${number ? ` au <b>${esc(number)}</b>` : ''}.</p><p>Indiquez la référence <b>${esc(p.ref)}</b> dans le motif.</p>`;
    return page(esc(org.name), `<p class="amount">${formatFCFA(p.amount)}</p>${body}`);
  });
}

function page(title: string, content: string) {
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title>
<style>body{font:16px/1.5 system-ui,sans-serif;margin:0;background:#fafaf8;color:#141412;display:grid;place-items:center;min-height:100vh}main{background:#fff;border:1px solid #e9e7e2;border-radius:20px;padding:32px;max-width:360px;margin:16px;text-align:center}h1{font-size:18px;margin:0 0 16px}.amount{font-size:36px;font-weight:600;margin:0 0 8px}.ok{color:#8a6a00;font-weight:600}</style>
</head><body><main><h1>${title}</h1>${content}</main></body></html>`;
}
