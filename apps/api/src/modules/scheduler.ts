// Tâches planifiées : rapport du lundi et relances automatiques du matin.
import { isoDay, normalizePhone, formatPhone } from '@kola/core';
import { eq } from 'drizzle-orm';
import type { AppContext } from '../context.js';
import { organizations, orgSettings, type OrgSettings } from '../db/schema.js';
import type { ContactsService } from './contacts/service.js';
import type { OwnerService } from './owner/service.js';

/** Heure à partir de laquelle Kola envoie seul les relances du jour. */
export const AUTO_FOLLOW_UP_HOUR = 9;

export function createScheduler(ctx: AppContext, contacts: ContactsService, owner: OwnerService, log: (m: string, e?: unknown) => void) {
  const { db, clock, gateway } = ctx;

  async function patch(orgId: string, current: OrgSettings, values: Partial<OrgSettings>) {
    await db
      .update(organizations)
      .set({ settings: { ...current, ...values } })
      .where(eq(organizations.id, orgId));
  }

  async function weeklyReport(org: typeof organizations.$inferSelect, s: OrgSettings, now: Date) {
    if (!s.weeklyReport || now.getDay() !== 1 || now.getHours() < s.briefingHour) return false;
    if (s.lastReportAt && now.getTime() - new Date(s.lastReportAt).getTime() < 6 * 86_400_000) return false;
    const phone = normalizePhone(org.ownerPhone);
    if (!phone) return false;
    const sent = await gateway.send(org.id, phone, await owner.reportText(org.id));
    if (sent.ok) await patch(org.id, s, { lastReportAt: now.toISOString() });
    return sent.ok;
  }

  /** Envoie les relances proposées du jour, sauf aux clients qu'un humain suit et aux gros devis, laissés au vendeur. */
  async function autoFollowUps(org: typeof organizations.$inferSelect, s: OrgSettings, now: Date) {
    const day = isoDay(now);
    if (!s.autoFollowUp || now.getHours() < AUTO_FOLLOW_UP_HOUR || s.lastAutoFollowUpDay === day) return 0;
    const due = (await contacts.today(org.id)).filter((c) => c.suggestion && !c.handoff && c.wake?.key !== 'gros_devis');
    const done: string[] = [];
    for (const c of due) {
      const res = await contacts.followUp(org.id, c.id).catch((e) => log('Relance automatique impossible', e));
      if (res?.message.delivered) done.push(c.name || formatPhone(c.phone));
    }
    // Le jour est noté même si WhatsApp est coupé : on ne rattrape pas les relances en rafale plus tard.
    await patch(org.id, s, { lastAutoFollowUpDay: day });
    const phone = normalizePhone(org.ownerPhone);
    if (done.length && phone)
      await gateway.send(
        org.id,
        phone,
        `Kola : ${done.length} ${done.length > 1 ? 'relances envoyées' : 'relance envoyée'} ce matin (${done.join(', ')}).`,
      );
    return done.length;
  }

  return {
    weeklyReport,
    autoFollowUps,
    /** Un passage : à lancer toutes les quelques minutes. */
    async tick() {
      const now = clock();
      for (const org of await db.select().from(organizations)) {
        try {
          const s = orgSettings(org);
          await weeklyReport(org, s, now);
          await autoFollowUps(org, orgSettings((await db.select().from(organizations).where(eq(organizations.id, org.id)))[0] ?? org), now);
        } catch (e) {
          log(`Tâche planifiée en échec (${org.id})`, e);
        }
      }
    },
  };
}

export type Scheduler = ReturnType<typeof createScheduler>;
