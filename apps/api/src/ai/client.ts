// Client minimal pour les API compatibles OpenAI. Pas de SDK : moins de dépendances, mêmes possibilités.
import { AppError } from '../lib/errors.js';

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface ModelEndpoint {
  baseUrl: string;
  apiKey: string;
}

export interface ChatOptions extends ModelEndpoint {
  model: string;
  messages: ChatMessage[];
  temperature?: number;
  maxTokens?: number;
  timeoutMs?: number;
}

const trim = (url: string) => url.replace(/\/+$/, '');

async function call(url: string, init: RequestInit & { timeoutMs?: number }, apiKey: string): Promise<unknown> {
  let res: Response;
  try {
    res = await fetch(url, {
      ...init,
      headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json', ...init.headers },
      signal: AbortSignal.timeout(init.timeoutMs ?? 45_000),
    });
  } catch (e) {
    const timeout = e instanceof Error && e.name === 'TimeoutError';
    throw new AppError(502, 'ai_unreachable', timeout ? 'Le fournisseur d’IA met trop de temps à répondre' : 'Fournisseur d’IA injoignable');
  }
  const body = (await res.json().catch(() => null)) as { error?: { message?: string } | string } | null;
  if (!res.ok) {
    if (res.status === 401 || res.status === 403) throw new AppError(400, 'ai_key_refused', 'Clé refusée par le fournisseur d’IA');
    if (res.status === 429) throw new AppError(429, 'ai_rate_limited', 'Quota du fournisseur d’IA atteint, réessayez plus tard');
    const detail = typeof body?.error === 'string' ? body.error : body?.error?.message;
    throw new AppError(502, 'ai_error', `Erreur du fournisseur d’IA${detail ? ` : ${detail.slice(0, 200)}` : ''}`);
  }
  return body;
}

export async function chatCompletion(o: ChatOptions): Promise<string> {
  const data = (await call(
    `${trim(o.baseUrl)}/chat/completions`,
    {
      method: 'POST',
      body: JSON.stringify({ model: o.model, messages: o.messages, temperature: o.temperature ?? 0.3, max_tokens: o.maxTokens ?? 600 }),
      timeoutMs: o.timeoutMs,
    },
    o.apiKey,
  )) as { choices?: { message?: { content?: string | null } }[] };
  const text = data.choices?.[0]?.message?.content;
  if (typeof text !== 'string') throw new AppError(502, 'ai_error', 'Réponse vide du fournisseur d’IA');
  return text.trim();
}

/** Modèles disponibles avec cette clé, triés par nom. */
export async function listModels(o: ModelEndpoint): Promise<string[]> {
  const data = (await call(`${trim(o.baseUrl)}/models`, { method: 'GET', timeoutMs: 15_000 }, o.apiKey)) as { data?: { id?: string }[] };
  return (data.data ?? [])
    .map((m) => (m.id ?? '').replace(/^models\//, ''))
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b));
}
