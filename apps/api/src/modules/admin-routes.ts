import type { FastifyInstance, FastifyRequest } from 'fastify';
import { asc, eq } from 'drizzle-orm';
import { z } from 'zod';
import type { AppContext } from '../context.js';
import { memberships, organizations, users } from '../db/schema.js';
import { AppError } from '../lib/errors.js';
import { sessionOf } from '../plugins/auth.js';
import { DRIVERS } from '../whatsapp/driver.js';
import type { WhatsAppManager } from '../whatsapp/manager.js';
import type { AdminOrganization } from '../types.js';

async function requireAdmin(req: FastifyRequest) {
  if (!sessionOf(req).isAdmin) throw new AppError(403, 'forbidden', 'Réservé à l’administrateur de Kola');
}

/** Administration de la plateforme : la bibliothèque WhatsApp de chaque entreprise est choisie ici, pas par l'entreprise. */
export function adminRoutes(app: FastifyInstance, { db, config }: AppContext, manager: WhatsAppManager) {
  app.register(async (r) => {
    r.addHook('preHandler', requireAdmin);

    r.get('/api/admin/organizations', async (): Promise<AdminOrganization[]> => {
      const rows = await db
        .select({ id: organizations.id, name: organizations.name, createdAt: organizations.createdAt, ownerEmail: users.email })
        .from(organizations)
        .leftJoin(memberships, eq(memberships.organizationId, organizations.id))
        .leftJoin(users, eq(users.id, memberships.userId))
        .orderBy(asc(organizations.name));
      const status = await manager.overview();
      const seen = new Set<string>();
      return rows
        .filter((o) => !seen.has(o.id) && seen.add(o.id))
        .map((o) => {
          const wa = status.get(o.id);
          return {
            id: o.id,
            name: o.name,
            ownerEmail: o.ownerEmail,
            createdAt: o.createdAt.toISOString(),
            whatsapp: {
              state: wa?.state ?? 'arrete',
              phone: wa?.phone ?? null,
              driver: wa?.driver ?? config.WA_DEFAULT_DRIVER,
              error: wa?.error ?? null,
            },
          };
        });
    });

    r.put('/api/admin/organizations/:id/whatsapp-driver', async (req) => {
      const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
      const { driver } = z.object({ driver: z.enum(DRIVERS) }).parse(req.body);
      return manager.setDriver(id, driver);
    });
  });
}
