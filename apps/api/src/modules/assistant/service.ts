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
  /** Vrai seulement si une clé a été vérifiée auprès du fournisseur et n'a pas été refusée depuis. */
  configured: boolean;
  /** Le fournisseur a refusé la clé enregistrée lors d'un appel récent. */
  keyRejected: boolean;
  provider: string | null;
  baseUrl: string | null;
  model: string | null;
  /** Clé masquée, jamais la clé elle-même. */
  keyHint: string | null;
  /** Aperçu sans serveur seulement : l'IA y est simulée. */
  simulated?: boolean;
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

  /** Clé enregistrée, seulement si elle appartient au même fournisseur : on n'envoie jamais une clé à un autre. */
  async function savedKeyFor(orgId: string, provider: string, baseUrl: string): Promise<string | null> {
    const row = await settingsRow(orgId);
    if (!row?.apiKeyEncrypted || row.provider !== provider || row.baseUrl !== baseUrl) return null;
    return decrypt(row.apiKeyEncrypted, key);
  }

  /** Appel au modèle : si le fournisseur refuse la clé, l'app cesse d'afficher « Prêt ». */
  async function call(orgId: string, messages: ChatMessage[], maxTokens?: number) {
    const ep = await endpoint(orgId);
    try {
      return { raw: await chatCompletion({ ...ep, messages, ...(maxTokens && { maxTokens }) }), model: ep.model };
    } catch (e) {
      if (e instanceof AppError && e.code === 'ai_key_refused')
        await db.update(aiSettings).set({ keyRejectedAt: clock() }).where(eq(aiSettings.organizationId, orgId));
      throw e;
    }
  }

  return {
    providers: () => PROVIDERS,

    async settings(orgId: string): Promise<AiSettingsView> {
      const row = await settingsRow(orgId);
      if (!row) return { configured: false, keyRejected: false, provider: null, baseUrl: null, model: null, keyHint: null };
      return {
        configured: !!row.apiKeyEncrypted && !row.keyRejectedAt,
        keyRejected: !!row.keyRejectedAt,
        provider: row.provider,
        baseUrl: row.baseUrl,
        model: row.model,
        keyHint: row.apiKeyEncrypted ? maskKey(decrypt(row.apiKeyEncrypted, key)) : null,
      };
    },

    /** Enregistre seulement une clé que le fournisseur accepte, avec un modèle qu'elle ouvre. */
    async saveSettings(orgId: string, input: AiSettingsInput): Promise<AiSettingsView> {
      const baseUrl = resolveBaseUrl(input.provider, input.baseUrl);
      const apiKey = input.apiKey?.trim() || (await savedKeyFor(orgId, input.provider, baseUrl));
      if (!apiKey) throw badRequest('Collez la clé de ce fournisseur');
      const model = input.model.trim();
      const available = await listModels({ baseUrl, apiKey });
      if (available.length && !available.includes(model)) throw badRequest(`Le modèle « ${model} » n’est pas disponible avec cette clé`);
      const values = { provider: input.provider, baseUrl, model, apiKeyEncrypted: encrypt(apiKey, key), keyRejectedAt: null, updatedAt: clock() };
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
      return (await call(orgId, messages, 500)).raw;
    },

    /** Liste des modèles accessibles : vérifie au passage que la clé fonctionne. */
    /** Vérifie une clé en listant les modèles qu'elle ouvre. Sans clé collée, vérifie celle déjà enregistrée pour ce fournisseur. */
    async models(orgId: string, input: { provider: string; baseUrl?: string; apiKey?: string }): Promise<{ models: string[]; savedKey: boolean }> {
      const baseUrl = resolveBaseUrl(input.provider, input.baseUrl);
      const typed = input.apiKey?.trim();
      const apiKey = typed || (await savedKeyFor(orgId, input.provider, baseUrl));
      if (!apiKey) throw badRequest('Collez d’abord la clé du fournisseur');
      const models = await listModels({ baseUrl, apiKey });
      if (!typed) await db.update(aiSettings).set({ keyRejectedAt: null }).where(eq(aiSettings.organizationId, orgId));
      return { models, savedKey: !typed };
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
      const lastQuestion = [...history].reverse().find((m) => m.role === 'user')?.content ?? '';
      const [catalog, passages] = await Promise.all([
        db.select().from(catalogItems).where(eq(catalogItems.organizationId, orgId)).orderBy(asc(catalogItems.position)),
        knowledge.passagesFor(orgId, lastQuestion),
      ]);
      const system = buildSystemPrompt(org, catalog, passages, clock());
      const { raw, model } = await call(orgId, [{ role: 'system', content: system }, ...history.slice(-12)]);
      const { text, handoff, profile } = parseReply(raw);
      const sources = passages.length && !handoff ? await knowledge.sourcesFor(orgId, `${lastQuestion} ${text}`) : [];
      return { text, handoff, profile, sources, model };
    },
  };
}

export type AssistantService = ReturnType<typeof createAssistantService>;
