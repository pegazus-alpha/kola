import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { WhatsAppManager } from '../src/whatsapp/manager.js';
import { FakeDriver } from './fake-driver.js';
import { setup, signup } from './helpers.js';

// Une entreprise sans modèle d'IA : Kola ne doit jamais laisser le client sans réponse en silence.
let t: Awaited<ReturnType<typeof setup>>;
let headers: { cookie: string };
const wait = (ms = 200) => new Promise((r) => setTimeout(r, ms));

beforeAll(async () => {
  t = await setup({
    whatsapp: (db) => new WhatsAppManager({ db, dataDir: '/tmp/kola-test-agent', loadDriver: async (n, o) => new FakeDriver(n, o), log: () => {} }),
  });
  headers = { cookie: (await signup(t.app, 'sans-ia@test.cm')).cookie };
  await t.app.inject({ method: 'PATCH', url: '/api/organization', headers, payload: { ownerPhone: '690 44 55 66' } });
  await t.app.inject({ method: 'POST', url: '/api/whatsapp/connect', headers });
  await wait(50);
  FakeDriver.last!.scanned('237690999999');
  await wait(50);
});
afterAll(() => t.close());

describe('sans modèle d’IA', () => {
  it('prévient le client, passe la main et alerte le propriétaire', async () => {
    FakeDriver.last!.receive({ phone: '237677000001', name: 'M. Biya', text: 'Bonjour, vous avez du fer de 12 ?' });
    await wait();
    const sent = FakeDriver.last!.sent;
    expect(sent[0]).toEqual({ phone: '237677000001', text: 'Merci pour votre message. Je transmets à Paul, qui vous répond très vite.' });
    expect(sent[1]).toMatchObject({ phone: '237690445566', text: expect.stringMatching(/aucun modèle d’ia n’est prêt/) });
    const [c] = (await t.app.inject({ url: '/api/conversations', headers })).json();
    expect(c.handoff).toMatchObject({ by: 'agent', answered: false });
  });
});

describe('mode démonstration', () => {
  it('est refusé tant qu’il n’est pas activé', async () => {
    const res = await t.app.inject({ method: 'POST', url: '/api/demo/client-message', headers, payload: { phone: '699000111', body: 'Bonjour' } });
    expect(res.statusCode).toBe(400);
  });

  it('fait travailler Kola sans rien envoyer sur WhatsApp, puis efface les essais', async () => {
    await t.app.inject({ method: 'PATCH', url: '/api/organization', headers, payload: { settings: { demoMode: true } } });
    const before = FakeDriver.last!.sent.length;
    const res = await t.app.inject({
      method: 'POST',
      url: '/api/demo/client-message',
      headers,
      payload: { phone: '699000111', name: 'Client test', body: 'On peut prendre rendez-vous jeudi ?' },
    });
    expect(res.json()).toMatchObject({ source: 'demo', handoff: { reason: 'Rendez-vous' } });
    expect(FakeDriver.last!.sent.length).toBe(before);
    const fiche = (await t.app.inject({ url: `/api/contacts/${res.json().id}`, headers })).json();
    expect(fiche.messages.at(-1)).toMatchObject({ author: 'agent', delivered: true, body: expect.stringMatching(/pour fixer le rendez-vous/) });

    await t.app.inject({ method: 'PATCH', url: '/api/organization', headers, payload: { settings: { demoMode: false } } });
    const list = (await t.app.inject({ url: '/api/contacts', headers })).json();
    expect(list.some((c: { source: string }) => c.source === 'demo')).toBe(false);
  });
});

describe('réglages du passage de main', () => {
  it('garde les cas ajoutés par l’entreprise et respecte un sujet désactivé', async () => {
    const res = await t.app.inject({
      method: 'PATCH',
      url: '/api/organization',
      headers,
      payload: { settings: { handoff: { topics: { negociation: false }, custom: ['Commande de plus de 100 sacs'] } } },
    });
    expect(res.json().settings.handoff).toEqual({
      topics: { paiement: true, rendez_vous: true, reclamation: true, negociation: false, humain: true },
      custom: ['Commande de plus de 100 sacs'],
    });
  });
});
