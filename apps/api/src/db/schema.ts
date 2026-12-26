import { sql } from 'drizzle-orm';
import {
  bigint,
  bigserial,
  boolean,
  customType,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import type { Author, Handoff, PaymentDue, Stage } from '@kola/core';

const id = () => uuid('id').primaryKey().defaultRandom();
const createdAt = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow();
const ts = (name: string) => timestamp(name, { withTimezone: true });
const day = (name: string) => date(name, { mode: 'string' });

export interface OrgSettings {
  autoReply: boolean;
  autoFollowUp: boolean;
  briefingHour: number;
  thresholdMultiplier: number;
  manualThreshold: number | null;
  /** Rapport de la semaine envoyé au propriétaire sur WhatsApp, le lundi à briefingHour. */
  weeklyReport: boolean;
  /** Dernier rapport envoyé (ISO). */
  lastReportAt: string | null;
  /** Dernier jour où Kola a envoyé seul les relances (AAAA-MM-JJ). */
  lastAutoFollowUpDay: string | null;
}

export const DEFAULT_ORG_SETTINGS: OrgSettings = {
  autoReply: true,
  autoFollowUp: false,
  briefingHour: 7,
  thresholdMultiplier: 2,
  manualThreshold: null,
  weeklyReport: true,
  lastReportAt: null,
  lastAutoFollowUpDay: null,
};

/** Réglages complets d'une entreprise, y compris les clés ajoutées après sa création. */
export function orgSettings(org: { settings: Partial<OrgSettings> }): OrgSettings {
  return { ...DEFAULT_ORG_SETTINGS, ...org.settings };
}

/** Une PME cliente de Kola. Toutes les données métier sont rattachées à une organisation. */
export const organizations = pgTable('organizations', {
  id: id(),
  name: text('name').notNull(),
  ownerName: text('owner_name').notNull().default(''),
  ownerPhone: text('owner_phone').notNull().default(''),
  address: text('address').notNull().default(''),
  hours: text('hours').notNull().default(''),
  mtnNumber: text('mtn_number').notNull().default(''),
  orangeNumber: text('orange_number').notNull().default(''),
  settings: jsonb('settings').$type<OrgSettings>().notNull().default(DEFAULT_ORG_SETTINGS),
  /** Nom sous lequel l'assistant se présente aux clients. */
  assistantName: text('assistant_name').notNull().default(''),
  /** Consignes clés données par l'entreprise à son assistant. */
  assistantInstructions: text('assistant_instructions').notNull().default(''),
  createdAt: createdAt(),
});

export const users = pgTable(
  'users',
  {
    id: id(),
    email: text('email').notNull(),
    name: text('name').notNull().default(''),
    passwordHash: text('password_hash').notNull(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex('users_email_key').on(sql`lower(${t.email})`)],
);

export const memberships = pgTable(
  'memberships',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    role: text('role', { enum: ['owner', 'member'] })
      .notNull()
      .default('member'),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.organizationId] })],
);

/** Sessions de connexion. On ne garde que l'empreinte SHA-256 du jeton envoyé dans le cookie. */
export const sessions = pgTable(
  'sessions',
  {
    tokenHash: text('token_hash').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    expiresAt: ts('expires_at').notNull(),
    createdAt: createdAt(),
  },
  (t) => [index('sessions_user_idx').on(t.userId)],
);

export const catalogItems = pgTable(
  'catalog_items',
  {
    id: id(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    price: bigint('price', { mode: 'number' }).notNull(),
    unit: text('unit').notNull().default(''),
    position: integer('position').notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [index('catalog_items_org_idx').on(t.organizationId)],
);

/** Fiche client. Les champs de suivi alimentent le moteur de relances de @kola/core. */
export const contacts = pgTable(
  'contacts',
  {
    id: id(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    phone: text('phone').notNull(),
    name: text('name').notNull().default(''),
    company: text('company').notNull().default(''),
    notes: text('notes').notNull().default(''),
    source: text('source', { enum: ['whatsapp', 'manuel'] })
      .notNull()
      .default('manuel'),
    stage: text('stage').$type<Stage>().notNull().default('nouveau'),
    lastIntent: text('last_intent'),
    quoteAmount: bigint('quote_amount', { mode: 'number' }),
    quoteSentAt: ts('quote_sent_at'),
    promiseDate: day('promise_date'),
    contractEnd: day('contract_end'),
    paymentDue: jsonb('payment_due').$type<PaymentDue>(),
    snoozedUntil: day('snoozed_until'),
    cooldownUntil: day('cooldown_until'),
    manualWake: day('manual_wake'),
    followUpsWithoutReply: integer('follow_ups_without_reply').notNull().default(0),
    handoff: jsonb('handoff').$type<Handoff>(),
    lastInboundAt: ts('last_inbound_at'),
    lastOutboundAt: ts('last_outbound_at'),
    lastSeenAt: ts('last_seen_at'),
    createdAt: createdAt(),
    updatedAt: ts('updated_at').notNull().defaultNow(),
  },
  (t) => [uniqueIndex('contacts_org_phone_key').on(t.organizationId, t.phone), index('contacts_org_idx').on(t.organizationId)],
);

export const messages = pgTable(
  'messages',
  {
    id: id(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    contactId: uuid('contact_id')
      .notNull()
      .references(() => contacts.id, { onDelete: 'cascade' }),
    direction: text('direction', { enum: ['in', 'out'] }).notNull(),
    author: text('author').$type<Author>().notNull(),
    body: text('body').notNull(),
    intent: text('intent'),
    delivered: boolean('delivered').notNull().default(true),
    error: text('error'),
    sentAt: ts('sent_at').notNull().defaultNow(),
    /** Ordre d'arrivée, pour départager deux messages de la même seconde. */
    seq: bigserial('seq', { mode: 'number' }).notNull(),
  },
  (t) => [index('messages_contact_idx').on(t.contactId, t.sentAt, t.seq)],
);

export const payments = pgTable(
  'payments',
  {
    id: id(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    contactId: uuid('contact_id')
      .notNull()
      .references(() => contacts.id, { onDelete: 'cascade' }),
    ref: text('ref').notNull(),
    amount: bigint('amount', { mode: 'number' }).notNull(),
    operator: text('operator', { enum: ['mtn', 'orange'] }).notNull(),
    status: text('status', { enum: ['en_attente', 'paye'] })
      .notNull()
      .default('en_attente'),
    createdAt: createdAt(),
    paidAt: ts('paid_at'),
  },
  (t) => [uniqueIndex('payments_ref_key').on(t.ref), index('payments_org_idx').on(t.organizationId)],
);

export type Organization = typeof organizations.$inferSelect;
export type User = typeof users.$inferSelect;
export type Contact = typeof contacts.$inferSelect;
export type Message = typeof messages.$inferSelect;
export type Payment = typeof payments.$inferSelect;
export type CatalogItem = typeof catalogItems.$inferSelect;

/** Modèle d'IA choisi par l'entreprise. La clé est chiffrée (AES-256-GCM) avec ENCRYPTION_KEY. */
export const aiSettings = pgTable('ai_settings', {
  organizationId: uuid('organization_id')
    .primaryKey()
    .references(() => organizations.id, { onDelete: 'cascade' }),
  provider: text('provider').notNull(),
  baseUrl: text('base_url').notNull(),
  model: text('model').notNull(),
  apiKeyEncrypted: text('api_key_encrypted'),
  updatedAt: ts('updated_at').notNull().defaultNow(),
});

/** Une source de connaissances : fichier importé ou texte collé. */
export const knowledgeSources = pgTable(
  'knowledge_sources',
  {
    id: id(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    kind: text('kind', { enum: ['fichier', 'texte'] }).notNull(),
    title: text('title').notNull(),
    filename: text('filename'),
    mimeType: text('mime_type'),
    sizeBytes: integer('size_bytes'),
    chars: integer('chars').notNull(),
    createdAt: createdAt(),
  },
  (t) => [index('knowledge_sources_org_idx').on(t.organizationId)],
);

const tsvector = customType<{ data: string }>({ dataType: () => 'tsvector' });

/** Passages découpés dans les sources, indexés en recherche plein texte (français). */
export const knowledgeChunks = pgTable(
  'knowledge_chunks',
  {
    id: id(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    sourceId: uuid('source_id')
      .notNull()
      .references(() => knowledgeSources.id, { onDelete: 'cascade' }),
    position: integer('position').notNull(),
    content: text('content').notNull(),
    search: tsvector('search').generatedAlwaysAs(sql`to_tsvector('french', content)`),
  },
  (t) => [index('knowledge_chunks_org_idx').on(t.organizationId), index('knowledge_chunks_search_idx').using('gin', t.search)],
);

export type AiSettings = typeof aiSettings.$inferSelect;
export type KnowledgeSource = typeof knowledgeSources.$inferSelect;

/** Numéro WhatsApp relié à l'entreprise. La session elle-même est gardée sur disque (DATA_DIR). */
export const whatsappConnections = pgTable('whatsapp_connections', {
  organizationId: uuid('organization_id')
    .primaryKey()
    .references(() => organizations.id, { onDelete: 'cascade' }),
  driver: text('driver', { enum: ['baileys', 'wwebjs'] }).notNull(),
  phone: text('phone'),
  /** « actif » : à rouvrir au démarrage du serveur. */
  active: boolean('active').notNull().default(true),
  updatedAt: ts('updated_at').notNull().defaultNow(),
});
