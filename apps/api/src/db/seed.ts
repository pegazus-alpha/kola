// Remplit la base avec l'entreprise de démonstration. Usage : pnpm --filter @kola/api db:seed
import { addDays, isoDay } from '@kola/core';
import { eq, sql } from 'drizzle-orm';
import { loadConfig } from '../config.js';
import type { AppContext } from '../context.js';
import { hashPassword } from '../lib/password.js';
import { createContactsService } from '../modules/contacts/service.js';
import { memoryGateway } from '../whatsapp/gateway.js';
import { createDatabase, type Database } from './client.js';
import { createKnowledgeService } from '../modules/knowledge/service.js';
import { DEMO_ASSISTANT, DEMO_CATALOG, DEMO_KNOWLEDGE, DEMO_ORGANIZATION, DEMO_SCRIPTS } from './demo-data.js';
import { runMigrations } from './migrate.js';
import { catalogItems, contacts, memberships, organizations, users } from './schema.js';

export const DEMO_LOGIN = { email: 'demo@kola.app', password: 'kola-demo-2027' };

export async function seedDemo(db: Database, config: AppContext['config'], today = new Date()): Promise<string> {
  const existing = await db
    .select()
    .from(users)
    .where(sql`lower(${users.email}) = ${DEMO_LOGIN.email}`);
  if (existing.length) {
    const [m] = await db.select().from(memberships).where(eq(memberships.userId, existing[0]!.id));
    await db.delete(organizations).where(eq(organizations.id, m!.organizationId));
    await db.delete(users).where(eq(users.id, existing[0]!.id));
  }
  const [org] = await db
    .insert(organizations)
    .values({ ...DEMO_ORGANIZATION, ...DEMO_ASSISTANT })
    .returning();
  const [user] = await db
    .insert(users)
    .values({ email: DEMO_LOGIN.email, name: 'Paul', passwordHash: await hashPassword(DEMO_LOGIN.password) })
    .returning();
  await db.insert(memberships).values({ userId: user!.id, organizationId: org!.id, role: 'owner' });
  await db.insert(catalogItems).values(DEMO_CATALOG.map((it, position) => ({ ...it, position, organizationId: org!.id })));

  const knowledge = createKnowledgeService({ db, config, clock: () => today, gateway: memoryGateway() });
  for (const k of DEMO_KNOWLEDGE) await knowledge.addText(org!.id, k.title, k.text);

  let now = today;
  const service = createContactsService({ db, config, clock: () => now, gateway: memoryGateway() });
  for (const s of DEMO_SCRIPTS) {
    let contactId = '';
    for (const [days, dir, text, by] of s.events) {
      now = addDays(today, days);
      now.setHours(10, 15, 0, 0);
      if (dir === 'in') contactId = (await service.receive(org!.id, { phone: s.phone, name: s.name, body: text })).contact.id;
      else await service.send(org!.id, contactId, text, by ?? 'humain');
    }
    const patch: Partial<typeof contacts.$inferInsert> = { name: s.name, company: s.company };
    if (s.stage) patch.stage = s.stage;
    if (s.contractEndIn) patch.contractEnd = isoDay(addDays(today, s.contractEndIn));
    if (s.paymentDue) {
      Object.assign(patch, {
        paymentDue: { amount: s.paymentDue.amount, dueDate: isoDay(addDays(today, s.paymentDue.inDays)), status: 'en_attente' },
        stage: 'gagne',
        quoteAmount: null,
        lastIntent: 'promesse_datee',
        promiseDate: null,
      });
    }
    await db.update(contacts).set(patch).where(eq(contacts.id, contactId));
  }
  return org!.id;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const config = loadConfig();
  const { db, pool } = createDatabase(config.DATABASE_URL);
  await runMigrations(db);
  await seedDemo(db, config);
  await pool.end();
  console.log(`Démo prête. Connexion : ${DEMO_LOGIN.email} / ${DEMO_LOGIN.password}`);
}
