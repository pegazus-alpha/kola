import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { aiSettings } from '../src/db/schema.js';
import { chunkText } from '../src/modules/knowledge/extract.js';
import { startFakeAi } from './fake-ai.js';
import { setup, signup } from './helpers.js';

let t: Awaited<ReturnType<typeof setup>>;
let ai: Awaited<ReturnType<typeof startFakeAi>>;
let headers: { cookie: string };

beforeAll(async () => {
  t = await setup();
  ai = await startFakeAi((req) => {
    const question = req.messages.at(-1)!.content;
    if (/réduction/i.test(question)) return '[HUMAIN] Je transmets votre demande à Paul.';
    return req.messages[0]!.content.includes('Livraison gratuite à Douala') ? 'Oui, la livraison est gratuite à Douala.' : 'Je ne sais pas.';
  });
  headers = { cookie: (await signup(t.app, 'ia@test.cm')).cookie };
});
afterAll(async () => {
  await ai.close();
  await t.close();
});

describe('réglages du modèle', () => {
  it('signale qu’aucun modèle n’est configuré', async () => {
    const res = await t.app.inject({
      method: 'POST',
      url: '/api/assistant/chat',
      headers,
      payload: { messages: [{ role: 'user', content: 'Bonjour' }] },
    });
    expect(res.statusCode).toBe(409);
  });

  it('refuse une mauvaise clé et liste les modèles avec la bonne', async () => {
    const bad = await t.app.inject({
      method: 'POST',
      url: '/api/assistant/models',
      headers,
      payload: { provider: 'custom', baseUrl: ai.baseUrl, apiKey: 'mauvaise' },
    });
    expect(bad.statusCode).toBe(400);
    expect(bad.json().message).toBe('Clé refusée par le fournisseur d’IA');
    const ok = await t.app.inject({
      method: 'POST',
      url: '/api/assistant/models',
      headers,
      payload: { provider: 'custom', baseUrl: ai.baseUrl, apiKey: 'bonne-cle' },
    });
    expect(ok.json()).toEqual({ models: ['modele-a', 'modele-b'], savedKey: false });
  });

  it('refuse d’enregistrer une clé que le fournisseur rejette, et ne dit pas « Prêt »', async () => {
    const res = await t.app.inject({
      method: 'PUT',
      url: '/api/assistant/settings',
      headers,
      payload: { provider: 'custom', baseUrl: ai.baseUrl, model: 'modele-a', apiKey: 'fausse-cle' },
    });
    expect(res.statusCode).toBe(400);
    expect((await t.app.inject({ url: '/api/assistant/settings', headers })).json()).toMatchObject({ configured: false });
  });

  it('refuse un modèle que la clé n’ouvre pas', async () => {
    const res = await t.app.inject({
      method: 'PUT',
      url: '/api/assistant/settings',
      headers,
      payload: { provider: 'custom', baseUrl: ai.baseUrl, model: 'modele-inconnu', apiKey: 'bonne-cle' },
    });
    expect(res.json().message).toMatch(/n’est pas disponible/);
  });

  it('chiffre la clé et ne la renvoie jamais', async () => {
    const res = await t.app.inject({
      method: 'PUT',
      url: '/api/assistant/settings',
      headers,
      payload: { provider: 'custom', baseUrl: ai.baseUrl, model: 'modele-a', apiKey: 'bonne-cle' },
    });
    expect(res.json()).toMatchObject({ configured: true, model: 'modele-a', keyHint: 'bon••••-cle' });
    expect(res.body).not.toContain('bonne-cle');
    const [row] = await t.db.select().from(aiSettings);
    expect(row!.apiKeyEncrypted).not.toContain('bonne-cle');
    // Changer de modèle sans recoller la clé garde la clé enregistrée.
    const again = await t.app.inject({
      method: 'PUT',
      url: '/api/assistant/settings',
      headers,
      payload: { provider: 'custom', baseUrl: ai.baseUrl, model: 'modele-b' },
    });
    expect(again.json()).toMatchObject({ configured: true, model: 'modele-b' });

    // Vérifier sans recoller la clé vérifie celle enregistrée, et le dit.
    const saved = await t.app.inject({ method: 'POST', url: '/api/assistant/models', headers, payload: { provider: 'custom', baseUrl: ai.baseUrl } });
    expect(saved.json()).toMatchObject({ savedKey: true });
  });

  it('n’envoie jamais la clé enregistrée à un autre fournisseur', async () => {
    const before = ai.auth.length;
    const check = await t.app.inject({ method: 'POST', url: '/api/assistant/models', headers, payload: { provider: 'groq' } });
    expect(check.json().message).toBe('Collez d’abord la clé du fournisseur');
    const save = await t.app.inject({ method: 'PUT', url: '/api/assistant/settings', headers, payload: { provider: 'groq', model: 'llama' } });
    expect(save.json().message).toBe('Collez la clé de ce fournisseur');
    expect(ai.auth.length).toBe(before);
  });
});

describe('entraînement et discussion de test', () => {
  it('apprend un texte et s’en sert pour répondre', async () => {
    await t.app.inject({
      method: 'PATCH',
      url: '/api/assistant/profile',
      headers,
      payload: { assistantName: 'Awa', assistantInstructions: 'Toujours vouvoyer.' },
    });
    const added = await t.app.inject({
      method: 'POST',
      url: '/api/knowledge/text',
      headers,
      payload: { title: 'Conditions de vente', text: 'Livraison gratuite à Douala pour toute commande de plus de 100 sacs.' },
    });
    expect(added.statusCode).toBe(201);
    const res = await t.app.inject({
      method: 'POST',
      url: '/api/assistant/chat',
      headers,
      payload: { messages: [{ role: 'user', content: 'Vous livrez à Douala ?' }] },
    });
    expect(res.json()).toMatchObject({ text: 'Oui, la livraison est gratuite à Douala.', handoff: false, sources: ['Conditions de vente'] });
    const system = ai.requests.at(-1)!.messages[0]!.content;
    expect(system).toContain('Tu es Awa');
    expect(system).toContain('Toujours vouvoyer.');
    expect(ai.auth.at(-1)).toBe('Bearer bonne-cle');
  });

  it('passe la main quand le client négocie', async () => {
    const res = await t.app.inject({
      method: 'POST',
      url: '/api/assistant/chat',
      headers,
      payload: { messages: [{ role: 'user', content: 'Une réduction ?' }] },
    });
    expect(res.json()).toMatchObject({ text: 'Je transmets votre demande à Paul.', handoff: true });
  });

  it('importe un fichier texte', async () => {
    const boundary = '----kola';
    const payload = [
      `--${boundary}`,
      'Content-Disposition: form-data; name="file"; filename="horaires.txt"',
      'Content-Type: text/plain',
      '',
      'Nous sommes ouverts du lundi au samedi de 8 h à 18 h, le dimanche matin sur rendez-vous.',
      `--${boundary}--`,
      '',
    ].join('\r\n');
    const res = await t.app.inject({
      method: 'POST',
      url: '/api/knowledge/files',
      headers: { ...headers, 'content-type': `multipart/form-data; boundary=${boundary}` },
      payload,
    });
    expect(res.statusCode).toBe(201);
    expect(res.json()).toMatchObject({ kind: 'fichier', title: 'horaires' });
    const list = (await t.app.inject({ url: '/api/knowledge', headers })).json();
    expect(list).toHaveLength(2);
    expect((await t.app.inject({ method: 'DELETE', url: `/api/knowledge/${list[0].id}`, headers })).statusCode).toBe(204);
  });

  it('cherche dans une grande base les passages utiles', async () => {
    const filler = Array.from({ length: 60 }, (_, i) => `Paragraphe ${i} sur la plomberie, les tuyaux et les robinets en PVC.`).join('\n\n');
    await t.app.inject({ method: 'POST', url: '/api/knowledge/text', headers, payload: { title: 'Catalogue plomberie', text: filler.repeat(10) } });
    await t.app.inject({
      method: 'POST',
      url: '/api/knowledge/text',
      headers,
      payload: { title: 'Garantie', text: 'La garantie des chauffe-eau est de deux ans, pièces et main-d’œuvre.' },
    });
    await t.app.inject({
      method: 'POST',
      url: '/api/assistant/chat',
      headers,
      payload: { messages: [{ role: 'user', content: 'Quelle garantie pour un chauffe-eau ?' }] },
    });
    const system = ai.requests.at(-1)!.messages[0]!.content;
    expect(system).toContain('garantie des chauffe-eau est de deux ans');
    expect(system.length).toBeLessThan(15_000);
    const { rows } = await t.db.execute<{ n: number }>(sql`select count(*)::int as n from knowledge_chunks`);
    const n = rows[0]!.n;
    expect(n).toBeGreaterThan(10);
  });
});

describe('chunkText', () => {
  it('découpe sans perdre de texte et respecte la taille', () => {
    const text = Array.from({ length: 40 }, (_, i) => `Phrase numéro ${i} avec quelques mots.`).join(' ');
    const chunks = chunkText(text, 200, 30);
    expect(chunks.every((c) => c.length <= 300)).toBe(true);
    expect(chunks.join(' ')).toContain('Phrase numéro 39');
  });
});
