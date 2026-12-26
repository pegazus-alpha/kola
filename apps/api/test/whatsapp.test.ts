import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { whatsappConnections } from '../src/db/schema.js';
import { WhatsAppManager } from '../src/whatsapp/manager.js';
import { startFakeAi } from './fake-ai.js';
import { FakeDriver } from './fake-driver.js';
import { setup, signup } from './helpers.js';

let t: Awaited<ReturnType<typeof setup>>;
let ai: Awaited<ReturnType<typeof startFakeAi>>;
let headers: { cookie: string };
const wait = (ms = 80) => new Promise((r) => setTimeout(r, ms));
const driver = () => FakeDriver.last!;

beforeAll(async () => {
  t = await setup({
    whatsapp: (db) =>
      new WhatsAppManager({ db, dataDir: '/tmp/kola-test-data', loadDriver: async (name, o) => new FakeDriver(name, o), log: () => {} }),
  });
  ai = await startFakeAi((req) => {
    const q = req.messages.at(-1)!.content;
    if (/patron/i.test(q)) return '[HUMAIN] Je transmets votre demande à Paul, qui vous répond vite.';
    if (/je suis/i.test(q))
      return 'Enchanté M. Kamga, que puis-je pour vous ?\n[FICHE] {"nom": "M. Kamga", "entreprise": "Kamga BTP", "besoin": "300 sacs de ciment"}';
    return 'Le sac de ciment est à 5 200 F.';
  });
  headers = { cookie: (await signup(t.app, 'wa@test.cm')).cookie };
  await t.app.inject({ method: 'PATCH', url: '/api/organization', headers, payload: { ownerPhone: '6 90 11 22 33' } });
  await t.app.inject({
    method: 'PUT',
    url: '/api/assistant/settings',
    headers,
    payload: { provider: 'custom', baseUrl: ai.baseUrl, model: 'm', apiKey: 'bonne-cle' },
  });
});
afterAll(async () => {
  await ai.close();
  await t.close();
});

describe('connexion par QR', () => {
  it('montre un QR puis le numéro relié', async () => {
    const res = await t.app.inject({ method: 'POST', url: '/api/whatsapp/connect', headers, payload: { driver: 'baileys' } });
    expect(res.statusCode).toBe(200);
    await wait();
    let status = (await t.app.inject({ url: '/api/whatsapp', headers })).json();
    expect(status).toMatchObject({ state: 'qr', driver: 'baileys' });
    expect(status.qr).toMatch(/^data:image\/png;base64,/);
    driver().scanned();
    await wait();
    status = (await t.app.inject({ url: '/api/whatsapp', headers })).json();
    expect(status).toMatchObject({ state: 'connecte', phone: '237690000000', qr: null });
  });
});

describe('réponses automatiques', () => {
  it('répond au client avec l’assistant et garde la conversation', async () => {
    await driver().receive({ text: 'Bonjour, c’est combien le ciment ?' });
    await wait(300);
    expect(driver().sent.at(-1)).toEqual({ phone: '237677112233', text: 'Le sac de ciment est à 5 200 F.' });
    const [conv] = (await t.app.inject({ url: '/api/conversations', headers })).json();
    expect(conv.lastMessage).toMatchObject({ author: 'agent', body: 'Le sac de ciment est à 5 200 F.' });
  });

  it('complète la fiche avec ce que le client dit de lui', async () => {
    await driver().receive({ text: 'Je suis Kamga de Kamga BTP, il me faut 300 sacs' });
    await wait(300);
    expect(driver().sent.at(-1)!.text).toBe('Enchanté M. Kamga, que puis-je pour vous ?');
    const [c] = (await t.app.inject({ url: '/api/contacts', headers })).json();
    expect(c).toMatchObject({ company: 'Kamga BTP' });
    expect(c.notes).toContain('300 sacs de ciment');
  });

  it('passe la main, prévient le propriétaire, puis se tait', async () => {
    await driver().receive({ text: 'Je veux parler au patron' });
    await wait(300);
    const sent = driver().sent;
    expect(sent.some((m) => m.phone === '237677112233' && m.text.startsWith('Je transmets'))).toBe(true);
    const alert = sent.find((m) => m.phone === '237690112233');
    expect(alert?.text).toMatch(/a besoin de vous/);
    expect(alert?.text).toContain('https://kola.test/conversations/');
    const [c] = (await t.app.inject({ url: '/api/conversations', headers })).json();
    expect(c.handoff).toMatchObject({ by: 'agent', answered: false });

    const before = sent.length;
    await driver().receive({ text: 'Vous êtes là ?' });
    await wait(300);
    expect(sent.length).toBe(before);
  });

  it('répond au propriétaire qui écrit depuis son numéro', async () => {
    await driver().receive({ phone: '237690112233', name: 'Paul', text: 'Qui attend une réponse ?' });
    await wait(300);
    const answer = driver().sent.at(-1)!;
    expect(answer.phone).toBe('237690112233');
    expect(answer.text).toMatch(/^1 client attend votre réponse/);
    expect(answer.text).toContain('https://kola.test/conversations/');
    const list = (await t.app.inject({ url: '/api/contacts', headers })).json();
    expect(list).toHaveLength(1); // le propriétaire n'est pas devenu un client
  });

  it('envoie les messages du vendeur par WhatsApp', async () => {
    const [c] = (await t.app.inject({ url: '/api/conversations', headers })).json();
    const res = (
      await t.app.inject({ method: 'POST', url: `/api/contacts/${c.id}/messages`, headers, payload: { body: 'Bonjour, Paul à l’appareil.' } })
    ).json();
    expect(res.message.delivered).toBe(true);
    expect(driver().sent.at(-1)).toEqual({ phone: '237677112233', text: 'Bonjour, Paul à l’appareil.' });
  });
});

describe('déconnexion', () => {
  it('délie le numéro', async () => {
    const res = (await t.app.inject({ method: 'POST', url: '/api/whatsapp/disconnect', headers })).json();
    expect(res.state).toBe('arrete');
    expect(driver().loggedOut).toBe(true);
    const rows = await t.db.select().from(whatsappConnections).where(eq(whatsappConnections.active, true));
    expect(rows).toHaveLength(0);
  });
});
