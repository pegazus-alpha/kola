import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import {
  addDays,
  applyInbound,
  applyManualEdit,
  applyOutbound,
  bigQuoteThreshold,
  classifyMessage,
  formatFCFA,
  isoDay,
  normalizePhone,
  type Author,
  type ContactPatch,
  type Stage,
} from '@kola/core';
import type { AppContext } from '../../context.js';
import { contacts, messages, organizations, payments, type Contact, type Message, type Organization } from '../../db/schema.js';
import { badRequest, notFound } from '../../lib/errors.js';
import { paymentRef } from '../../lib/tokens.js';
import { contactView, messageView, toState, type ContactView } from './view.js';

const OPERATORS = { mtn: 'MTN MoMo', orange: 'Orange Money' } as const;
export type Operator = keyof typeof OPERATORS;

export interface ContactInput {
  name?: string;
  phone?: string;
  company?: string;
  notes?: string;
  stage?: Stage;
  quoteAmount?: number | null;
  promiseDate?: string | null;
  contractEnd?: string | null;
}

/** Colonnes de la table modifiables à partir d'un patch du moteur. */
function toRow(p: ContactPatch): Partial<typeof contacts.$inferInsert> {
  const row: Partial<typeof contacts.$inferInsert> = {};
  const date = (v: unknown) => (v == null ? null : new Date(v as string));
  const day = (v: unknown) => (v == null ? null : isoDay(v as string));
  if ('name' in p) row.name = p.name ?? '';
  if ('stage' in p && p.stage) row.stage = p.stage;
  if ('lastIntent' in p) row.lastIntent = p.lastIntent ?? null;
  if ('quoteAmount' in p) row.quoteAmount = p.quoteAmount ?? null;
  if ('quoteSentAt' in p) row.quoteSentAt = date(p.quoteSentAt);
  if ('promiseDate' in p) row.promiseDate = day(p.promiseDate);
  if ('contractEnd' in p) row.contractEnd = day(p.contractEnd);
  if ('paymentDue' in p) row.paymentDue = p.paymentDue ?? null;
  if ('snoozedUntil' in p) row.snoozedUntil = day(p.snoozedUntil);
  if ('cooldownUntil' in p) row.cooldownUntil = day(p.cooldownUntil);
  if ('manualWake' in p) row.manualWake = day(p.manualWake);
  if ('followUpsWithoutReply' in p) row.followUpsWithoutReply = p.followUpsWithoutReply ?? 0;
  if ('handoff' in p) row.handoff = p.handoff ?? null;
  if ('lastInboundAt' in p) row.lastInboundAt = date(p.lastInboundAt);
  if ('lastOutboundAt' in p) row.lastOutboundAt = date(p.lastOutboundAt);
  if ('lastSeenAt' in p) row.lastSeenAt = date(p.lastSeenAt);
  return row;
}

export function createContactsService({ db, clock, config, gateway }: AppContext) {
  async function organization(orgId: string): Promise<Organization> {
    const [org] = await db.select().from(organizations).where(eq(organizations.id, orgId));
    if (!org) throw notFound('Entreprise');
    return org;
  }

  async function find(orgId: string, id: string): Promise<Contact> {
    const [c] = await db
      .select()
      .from(contacts)
      .where(and(eq(contacts.organizationId, orgId), eq(contacts.id, id)));
    if (!c) throw notFound('Client');
    return c;
  }

  async function save(c: Contact, patch: ContactPatch | Partial<typeof contacts.$inferInsert>, raw = false): Promise<Contact> {
    const row = raw ? (patch as Partial<typeof contacts.$inferInsert>) : toRow(patch as ContactPatch);
    const [updated] = await db
      .update(contacts)
      .set({ ...row, updatedAt: clock() })
      .where(eq(contacts.id, c.id))
      .returning();
    return updated!;
  }

  /** Seuil « gros devis » de l'entreprise, calibré sur ses devis. */
  async function threshold(org: Organization): Promise<number> {
    const rows = await db
      .select({ amount: contacts.quoteAmount })
      .from(contacts)
      .where(and(eq(contacts.organizationId, org.id), sql`${contacts.quoteAmount} is not null`));
    return bigQuoteThreshold(
      rows.map((r) => r.amount ?? 0),
      { manualThreshold: org.settings.manualThreshold, thresholdMultiplier: org.settings.thresholdMultiplier },
    ).value;
  }

  async function lastMessages(contactIds: string[]): Promise<Map<string, Message>> {
    if (!contactIds.length) return new Map();
    const rows = await db
      .selectDistinctOn([messages.contactId])
      .from(messages)
      .where(inArray(messages.contactId, contactIds))
      .orderBy(messages.contactId, desc(messages.sentAt), desc(messages.seq));
    return new Map(rows.map((m) => [m.contactId, m]));
  }

  async function views(org: Organization, rows: Contact[]): Promise<ContactView[]> {
    const [limit, last] = await Promise.all([threshold(org), lastMessages(rows.map((r) => r.id))]);
    const now = clock();
    return rows.map((c) => contactView(c, { now, threshold: limit, org, lastMessage: last.get(c.id) ?? null }));
  }

  async function view(org: Organization, c: Contact): Promise<ContactView> {
    return (await views(org, [c]))[0]!;
  }

  async function record(c: Contact, direction: 'in' | 'out', author: Author, body: string, extra: Partial<typeof messages.$inferInsert> = {}) {
    const [m] = await db
      .insert(messages)
      .values({ organizationId: c.organizationId, contactId: c.id, direction, author, body, sentAt: clock(), ...extra })
      .returning();
    return m!;
  }

  const service = {
    /** Toutes les fiches, avec leur réveil et leur dernier message. */
    async list(orgId: string): Promise<ContactView[]> {
      const org = await organization(orgId);
      const rows = await db.select().from(contacts).where(eq(contacts.organizationId, orgId)).orderBy(asc(contacts.name));
      return views(org, rows);
    },

    /** Conversations : les fiches qui ont au moins un message, la plus récente d'abord, celles à reprendre en tête. */
    async conversations(orgId: string): Promise<ContactView[]> {
      const all = await service.list(orgId);
      return all
        .filter((c) => c.lastMessage && c.stage !== 'perdu')
        .sort((a, b) => {
          const waitA = a.handoff && !a.handoff.answered ? 1 : 0;
          const waitB = b.handoff && !b.handoff.answered ? 1 : 0;
          return waitB - waitA || b.lastMessage!.sentAt.localeCompare(a.lastMessage!.sentAt);
        });
    },

    /** Relances du jour, de la plus urgente à la moins urgente. */
    async today(orgId: string): Promise<ContactView[]> {
      const all = await service.list(orgId);
      return all.filter((c) => c.wake?.due).sort((a, b) => a.wake!.level - b.wake!.level || b.wake!.overdueDays - a.wake!.overdueDays);
    },

    async get(orgId: string, id: string) {
      const org = await organization(orgId);
      const c = await find(orgId, id);
      const thread = await db.select().from(messages).where(eq(messages.contactId, id)).orderBy(asc(messages.sentAt), asc(messages.seq));
      return { contact: await view(org, c), messages: thread.map(messageView) };
    },

    async create(orgId: string, input: ContactInput & { phone: string }): Promise<ContactView> {
      const org = await organization(orgId);
      const phone = normalizePhone(input.phone);
      if (!phone) throw badRequest('Numéro de téléphone invalide');
      const now = clock();
      const [c] = await db
        .insert(contacts)
        .values({
          organizationId: orgId,
          phone,
          name: input.name?.trim() ?? '',
          company: input.company?.trim() ?? '',
          notes: input.notes ?? '',
          source: 'manuel',
          stage: input.stage ?? (input.quoteAmount ? 'devis' : 'nouveau'),
          lastIntent: 'nouveau',
          quoteAmount: input.quoteAmount ?? null,
          quoteSentAt: input.quoteAmount ? now : null,
          createdAt: now,
        })
        .onConflictDoNothing()
        .returning();
      if (!c) throw badRequest('Ce numéro a déjà une fiche');
      return view(org, c);
    },

    async update(orgId: string, id: string, input: ContactInput): Promise<ContactView> {
      const org = await organization(orgId);
      const c = await find(orgId, id);
      const raw: Partial<typeof contacts.$inferInsert> = {};
      if (input.phone !== undefined) {
        const phone = normalizePhone(input.phone);
        if (!phone) throw badRequest('Numéro de téléphone invalide');
        raw.phone = phone;
      }
      if (input.company !== undefined) raw.company = input.company.trim();
      if (input.notes !== undefined) raw.notes = input.notes;
      const patch = applyManualEdit(
        toState(c),
        {
          ...(input.name !== undefined && { name: input.name.trim() }),
          ...(input.stage !== undefined && { stage: input.stage }),
          ...(input.quoteAmount !== undefined && { quoteAmount: input.quoteAmount }),
          ...(input.promiseDate !== undefined && { promiseDate: input.promiseDate }),
          ...(input.contractEnd !== undefined && { contractEnd: input.contractEnd }),
        },
        clock(),
      );
      return view(org, await save(c, { ...toRow(patch), ...raw }, true));
    },

    async snooze(orgId: string, id: string, days: number) {
      const c = await find(orgId, id);
      return view(await organization(orgId), await save(c, { snoozedUntil: isoDay(addDays(clock(), days)), manualWake: null }));
    },
    async markLost(orgId: string, id: string) {
      const c = await find(orgId, id);
      return view(await organization(orgId), await save(c, { stage: 'perdu' }));
    },
    async takeOver(orgId: string, id: string) {
      const c = await find(orgId, id);
      return view(
        await organization(orgId),
        await save(c, { handoff: { reason: 'Repris par vous', at: clock().toISOString(), by: 'humain', answered: true } }),
      );
    },
    async release(orgId: string, id: string) {
      const c = await find(orgId, id);
      return view(await organization(orgId), await save(c, { handoff: null }));
    },

    /** Envoie un message au client sur WhatsApp et met la fiche à jour. */
    async send(orgId: string, id: string, body: string, author: Exclude<Author, 'client'> = 'humain') {
      const c = await find(orgId, id);
      const result = await gateway.send(orgId, c.phone, body);
      const message = await record(c, 'out', author, body, { delivered: result.ok, error: result.error ?? null });
      const updated = result.ok ? await save(c, applyOutbound(toState(c), body, author, clock())) : c;
      return { message: messageView(message), contact: await view(await organization(orgId), updated) };
    },

    /** Envoie la relance proposée (ou un texte retouché). */
    async followUp(orgId: string, id: string, body?: string) {
      const org = await organization(orgId);
      const current = await view(org, await find(orgId, id));
      const text = body?.trim() || current.suggestion;
      if (!text) throw badRequest('Aucune relance prévue pour ce client aujourd’hui');
      return service.send(orgId, id, text, 'relance');
    },

    /** Message reçu sur WhatsApp : crée la fiche au besoin, lit l'intention et met la fiche à jour. */
    async receive(orgId: string, input: { phone: string; name?: string; body: string }) {
      const phone = normalizePhone(input.phone);
      if (!phone) throw badRequest('Numéro de téléphone invalide');
      const now = clock();
      let [c] = await db
        .select()
        .from(contacts)
        .where(and(eq(contacts.organizationId, orgId), eq(contacts.phone, phone)));
      const isNew = !c;
      if (!c) {
        [c] = await db
          .insert(contacts)
          .values({ organizationId: orgId, phone, name: input.name ?? '', source: 'whatsapp', lastIntent: 'nouveau', createdAt: now })
          .returning();
      }
      const analysis = classifyMessage(input.body, now);
      const message = await record(c!, 'in', 'client', input.body, { intent: analysis.intent });
      const patch = applyInbound(toState(c!), analysis, now, isNew);
      if (!c!.name && input.name) patch.name = input.name;
      const updated = await save(c!, patch);
      return { message: messageView(message), contact: await view(await organization(orgId), updated), analysis };
    },

    /** Derniers messages d'une conversation, du plus ancien au plus récent. */
    async history(orgId: string, id: string, limit = 12) {
      await find(orgId, id);
      const rows = await db.select().from(messages).where(eq(messages.contactId, id)).orderBy(desc(messages.sentAt), desc(messages.seq)).limit(limit);
      return rows.reverse();
    },

    /** L'agent passe la main au vendeur : la conversation apparaît « à reprendre ». */
    async handOff(orgId: string, id: string, reason: string) {
      const c = await find(orgId, id);
      return save(c, { handoff: { reason, at: clock().toISOString(), by: 'agent', answered: false } });
    },

    /** Complète la fiche avec ce que l'assistant a appris, sans écraser ce que le vendeur a saisi. */
    async enrich(orgId: string, id: string, hints: { nom?: string; entreprise?: string; besoin?: string }) {
      const c = await find(orgId, id);
      const raw: Partial<typeof contacts.$inferInsert> = {};
      if (hints.nom && !c.name) raw.name = hints.nom;
      if (hints.entreprise && !c.company) raw.company = hints.entreprise;
      if (hints.besoin && !c.notes.includes(hints.besoin)) raw.notes = [c.notes, `Besoin : ${hints.besoin}`].filter(Boolean).join('\n');
      if (Object.keys(raw).length) await save(c, raw, true);
    },

    async organization(orgId: string) {
      return organization(orgId);
    },

    /** Lien de paiement MoMo ou Orange Money, envoyé au client sur WhatsApp. */
    async requestPayment(orgId: string, id: string, input: { amount: number; operator: Operator }) {
      const org = await organization(orgId);
      const c = await find(orgId, id);
      const ref = paymentRef();
      const [payment] = await db
        .insert(payments)
        .values({ organizationId: orgId, contactId: id, ref, amount: input.amount, operator: input.operator, createdAt: clock() })
        .returning();
      const number = input.operator === 'orange' ? org.orangeNumber : org.mtnNumber;
      const op = OPERATORS[input.operator];
      const lines = [
        `Voici le lien pour régler ${formatFCFA(input.amount)} par ${op} : ${config.APP_URL.replace(/\/$/, '')}/pay/${ref}`,
        `Référence : ${ref}`,
      ];
      if (number) lines.push(`Numéro ${op} : ${number} (${org.name})`);
      await save(c, {
        paymentDue: { amount: input.amount, dueDate: isoDay(clock()), status: 'en_attente', paymentId: payment!.id },
        ...(c.stage !== 'client' && { stage: 'gagne' }),
      });
      return service.send(orgId, id, lines.join('\n'), 'humain');
    },

    async confirmPayment(orgId: string, paymentId: string) {
      const [p] = await db
        .select()
        .from(payments)
        .where(and(eq(payments.organizationId, orgId), eq(payments.id, paymentId)));
      if (!p) throw notFound('Paiement');
      await db.update(payments).set({ status: 'paye', paidAt: clock() }).where(eq(payments.id, p.id));
      const c = await find(orgId, p.contactId);
      await save(c, { paymentDue: null, stage: 'client', quoteAmount: null, quoteSentAt: null, promiseDate: null, lastIntent: null });
      return service.send(orgId, c.id, `Paiement de ${formatFCFA(p.amount)} bien reçu (réf. ${p.ref}). Merci pour votre confiance.`, 'agent');
    },

    async payments(orgId: string) {
      return db.select().from(payments).where(eq(payments.organizationId, orgId)).orderBy(desc(payments.createdAt));
    },
  };
  return service;
}

export type ContactsService = ReturnType<typeof createContactsService>;
