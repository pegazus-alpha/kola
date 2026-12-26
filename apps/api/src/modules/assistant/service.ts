import { asc, eq } from 'drizzle-orm';
import { chatCompletion, listModels, type ChatMessage } from '../../ai/client.js';
import { findProvider, PROVIDERS } from '../../ai/providers.js';
import type { AppContext } from '../../context.js';
import { aiSettings, catalogItems, organizations } from '../../db/schema.js';
import { decrypt, encrypt, maskKey } from '../../lib/crypto.js';
import { AppError, badRequest, notFound } from '../../lib/errors.js';
import type { KnowledgeService } from '../knowledge/service.js';
import { buildSystemPrompt, parseReply, type ProfileHints } from './prompt.js';

export interface AiSettingsView {
  configured: boolean;
  provider: string | null;
  baseUrl: string | null;
  model: string | null;
  /** Clé masquée, jamais la clé elle-même. */
  keyHint: string | null;
}

export interface AiSettingsInput {
  provider: string;
  baseUrl?: string;
  model: string;
  /** Absente ou vide : on garde la clé déjà enregistrée. */
  apiKey?: string;
}

export interface AssistantReply {
  text: string;
  handoff: boolean;
  profile: ProfileHints | null;
  sources: string[];
  model: string;
}

const notConfigured = () => new AppError(409, 'ai_not_configured', 'Choisissez un modèle d’IA et collez sa clé dans Assistant, onglet Modèle');

export function createAssistantService(ctx: AppContext, knowledge: KnowledgeService) {
  const { db, config, clock } = ctx;
  const key = config.ENCRYPTION_KEY;

  async function settingsRow(orgId: string) {
    const [row] = await db.select().from(aiSettings).where(eq(aiSettings.organizationId, orgId));
    return row ?? null;
  }

  function resolveBaseUrl(provider: string, baseUrl?: string): string {
    const preset = findProvider(provider);
    if (!preset) throw badRequest('Fournisseur inconnu');
    const url = preset.id === 'custom' ? baseUrl?.trim() : preset.baseUrl;
    if (!url || !/^https?:\/\//.test(url)) throw badRequest('Adresse du fournisseur invalide');
    return url;
  }

  /** Point d'accès et clé en clair, pour un appel au modèle. */
  async function endpoint(orgId: string) {
    const row = await settingsRow(orgId);
    if (!row?.apiKeyEncrypted) throw notConfigured();
    return { baseUrl: row.baseUrl, model: row.model, apiKey: decrypt(row.apiKeyEncrypted, key) };
  }

  return {
    providers: () => PROVIDERS,

    async settings(orgId: string): Promise<AiSettingsView> {
      const row = await settingsRow(orgId);
      if (!row) return { configured: false, provider: null, baseUrl: null, model: null, keyHint: null };
      return {
        configured: !!row.apiKeyEncrypted,
        provider: row.provider,
        baseUrl: row.baseUrl,
        model: row.model,
        keyHint: row.apiKeyEncrypted ? maskKey(decrypt(row.apiKeyEncrypted, key)) : null,
      };
    },

    async saveSettings(orgId: string, input: AiSettingsInput): Promise<AiSettingsView> {
      const baseUrl = resolveBaseUrl(input.provider, input.baseUrl);
      const current = await settingsRow(orgId);
      const apiKeyEncrypted = input.apiKey?.trim() ? encrypt(input.apiKey.trim(), key) : (current?.apiKeyEncrypted ?? null);
      const values = { provider: input.provider, baseUrl, model: input.model.trim(), apiKeyEncrypted, updatedAt: clock() };
      await db
        .insert(aiSettings)
        .values({ organizationId: orgId, ...values })
        .onConflictDoUpdate({ target: aiSettings.organizationId, set: values });
      return this.settings(orgId);
    },

    /** Vrai si un modèle et sa clé sont enregistrés. */
    async isConfigured(orgId: string): Promise<boolean> {
      return !!(await settingsRow(orgId))?.apiKeyEncrypted;
    },

    /** Appel direct au modèle de l'entreprise, avec ses propres consignes (assistant du propriétaire). */
    async complete(orgId: string, messages: ChatMessage[]): Promise<string> {
      return chatCompletion({ ...(await endpoint(orgId)), messages, maxTokens: 500 });
    },

    /** Liste des modèles accessibles : vérifie au passage que la clé fonctionne. */
    async models(orgId: string, input: { provider: string; baseUrl?: string; apiKey?: string }): Promise<string[]> {
      const baseUrl = resolveBaseUrl(input.provider, input.baseUrl);
      const apiKey = input.apiKey?.trim() || (await endpoint(orgId).catch(() => null))?.apiKey;
      if (!apiKey) throw badRequest('Collez d’abord la clé du fournisseur');
      return listModels({ baseUrl, apiKey });
    },

    async updateProfile(orgId: string, input: { assistantName?: string; assistantInstructions?: string }) {
      const [org] = await db.update(organizations).set(input).where(eq(organizations.id, orgId)).returning();
      if (!org) throw notFound('Entreprise');
      return { assistantName: org.assistantName, assistantInstructions: org.assistantInstructions };
    },

    /**
     * Réponse de l'assistant à une conversation, comme il répondrait au client sur WhatsApp.
     * Sert à la discussion de test, puis aux réponses automatiques (phase 3).
     */
    async reply(orgId: string, history: ChatMessage[]): Promise<AssistantReply> {
      const [org] = await db.select().from(organizations).where(eq(organizations.id, orgId));
      if (!org) throw notFound('Entreprise');
      const ep = await endpoint(orgId);
      const lastQuestion = [...history].reverse().find((m) => m.role === 'user')?.content ?? '';
      const [catalog, passages] = await Promise.all([
        db.select().from(catalogItems).where(eq(catalogItems.organizationId, orgId)).orderBy(asc(catalogItems.position)),
        knowledge.passagesFor(orgId, lastQuestion),
      ]);
      const system = buildSystemPrompt(org, catalog, passages, clock());
      const raw = await chatCompletion({ ...ep, messages: [{ role: 'system', content: system }, ...history.slice(-12)] });
      const { text, handoff, profile } = parseReply(raw);
      const sources = passages.length && !handoff ? await knowledge.sourcesFor(orgId, `${lastQuestion} ${text}`) : [];
      return { text, handoff, profile, sources, model: ep.model };
    },
  };
}

export type AssistantService = ReturnType<typeof createAssistantService>;
