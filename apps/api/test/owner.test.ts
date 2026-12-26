import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { setup, signup } from './helpers.js';

let t: Awaited<ReturnType<typeof setup>>;
let headers: { cookie: string };
let clientId: string;
const ask = async (question: string) => (await t.app.inject({ method: 'POST', url: '/api/owner/ask', headers, payload: { question } })).json();

beforeAll(async () => {
  t = await setup();
  headers = { cookie: (await signup(t.app, 'owner-q@test.cm')).cookie };
  await t.app.inject({
    method: 'PATCH',
    url: '/api/organization',
    headers,
    payload: { ownerPhone: '690 11 22 33', settings: { autoFollowUp: true } },
  });
  const c = (await t.app.inject({ method: 'POST', url: '/api/contacts', headers, payload: { name: 'Mme Essomba', phone: '699000001' } })).json();
  clientId = c.id;
  await t.app.inject({
    method: 'POST',
    url: `/api/contacts/${c.id}/messages`,
    headers,
    payload: { body: 'Bonjour Madame, le devis total est de 384 000 F.' },
  });
  t.clock.now = new Date(2027, 0, 11, 9, 30); // lundi, cinq jours après le devis
});
afterAll(() => t.close());

describe('questions du propriétaire', () => {
  it('dit qui relancer, avec la relance proposée', async () => {
    const a = await ask('Qui relancer aujourd’hui ?');
    expect(a.intent).toBe('relances');
    expect(a.text).toBe('1 client à relancer aujourd’hui.');
    expect(a.items).toEqual([expect.objectContaining({ contactId: clientId, name: 'Mme Essomba', followUp: true })]);
  });

  it('liste les devis en cours', async () => {
    const a = await ask('mes devis en cours');
    expect(a.text).toMatch(/1 devis en cours, 384\u00a0000\u00a0F/);
  });

  it('donne le rapport de la semaine', async () => {
    const a = await ask('Rapport de la semaine');
    expect(a.report).toMatchObject({ quotes: 1, quotesAmount: 384_000, newClients: 1, dueToday: 1 });
  });

  it('propose des exemples quand il ne sait pas répondre sans IA', async () => {
    const a = await ask('Combien de sacs a pris Kamga ?');
    expect(a.text).toMatch(/Demandez par exemple/);
  });
});

describe('tâches planifiées', () => {
  it('attend que WhatsApp revienne au lieu de noter la journée comme faite', async () => {
    t.gateway.isConnected = () => false;
    const before = t.gateway.sent.length;
    await t.app.scheduler.tick();
    expect(t.gateway.sent.length).toBe(before);
    t.gateway.isConnected = () => true;
  });

  it('envoie le rapport du lundi et les relances du matin, une seule fois', async () => {
    await t.app.scheduler.tick();
    const toOwner = t.gateway.sent.filter((m) => m.phone === '237690112233');
    expect(toOwner[0]?.text).toMatch(/^Kola : votre rapport de la semaine/);
    expect(t.gateway.sent.some((m) => m.phone === '237699000001' && /384\u00a0000\u00a0F/.test(m.text))).toBe(true);
    expect(toOwner.at(-1)?.text).toBe('Kola : 1 relance envoyée ce matin (Mme Essomba).');

    const count = t.gateway.sent.length;
    await t.app.scheduler.tick();
    expect(t.gateway.sent.length).toBe(count);
    expect((await ask('Qui relancer ?')).items).toHaveLength(0);
  });
});
