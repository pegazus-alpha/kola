import type { FastifyInstance } from 'fastify';
import { asc, eq } from 'drizzle-orm';
import { z } from 'zod';
import type { AppContext } from '../../context.js';
import { catalogItems, organizations, orgSettings } from '../../db/schema.js';
import { notFound } from '../../lib/errors.js';
import { requireSession, sessionOf } from '../../plugins/auth.js';

const profile = z.object({
  name: z.string().min(1).max(120),
  ownerName: z.string().max(80),
  ownerPhone: z.string().max(30),
  address: z.string().max(200),
  hours: z.string().max(120),
  mtnNumber: z.string().max(30),
  orangeNumber: z.string().max(30),
});
const settings = z.object({
  autoReply: z.boolean(),
  autoFollowUp: z.boolean(),
  briefingHour: z.number().int().min(0).max(23),
  thresholdMultiplier: z.number().min(1).max(10),
  manualThreshold: z.number().int().positive().nullable(),
  weeklyReport: z.boolean(),
});
const catalog = z
  .array(z.object({ name: z.string().min(1).max(120), price: z.number().int().nonnegative(), unit: z.string().max(40).default('') }))
  .max(500);

export function organizationRoutes(app: FastifyInstance, { db }: AppContext) {
  app.register(async (r) => {
    r.addHook('preHandler', requireSession);
    const orgId = (req: Parameters<typeof sessionOf>[0]) => sessionOf(req).organization.id;

    r.get('/api/organization', async (req) => {
      const [org] = await db
        .select()
        .from(organizations)
        .where(eq(organizations.id, orgId(req)));
      if (!org) throw notFound('Entreprise');
      const items = await db.select().from(catalogItems).where(eq(catalogItems.organizationId, org.id)).orderBy(asc(catalogItems.position));
      return { ...org, settings: orgSettings(org), catalog: items.map(({ name, price, unit }) => ({ name, price, unit })) };
    });

    r.patch('/api/organization', async (req) => {
      const body = profile.extend({ settings: settings.partial() }).partial().parse(req.body);
      const [current] = await db
        .select()
        .from(organizations)
        .where(eq(organizations.id, orgId(req)));
      if (!current) throw notFound('Entreprise');
      const { settings: s, ...rest } = body;
      const [org] = await db
        .update(organizations)
        .set({ ...rest, ...(s && { settings: { ...orgSettings(current), ...s } }) })
        .where(eq(organizations.id, current.id))
        .returning();
      return org;
    });

    r.put('/api/organization/catalog', async (req) => {
      const items = catalog.parse(req.body);
      const id = orgId(req);
      await db.transaction(async (tx) => {
        await tx.delete(catalogItems).where(eq(catalogItems.organizationId, id));
        if (items.length) await tx.insert(catalogItems).values(items.map((it, position) => ({ ...it, position, organizationId: id })));
      });
      return items;
    });
  });
}
