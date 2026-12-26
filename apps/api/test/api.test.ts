import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { setup, signup } from './helpers.js';

let t: Awaited<ReturnType<typeof setup>>;
beforeAll(async () => {
  t = await setup();
});
afterAll(() => t.close());

describe('comptes', () => {
  it('crée une entreprise et son propriétaire', async () => {
    const { body } = await signup(t.app, 'owner@test.cm');
    expect(body.organization.name).toBe('Ndolo Matériaux');
    expect(body.role).toBe('owner');
  });

  it('refuse un second compte avec le même email', async () => {
    const res = await t.app.inject({
      method: 'POST',
      url: '/api/auth/signup',
      payload: { email: 'OWNER@test.cm', password: 'motdepasse-solide', name: 'X', organizationName: 'Y' },
    });
    expect(res.statusCode).toBe(409);
  });

  it('refuse un mauvais mot de passe sans dire si le compte existe', async () => {
    const res = await t.app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: 'owner@test.cm', password: 'pas-le-bon-mdp' } });
    expect(res.statusCode).toBe(401);
    expect(res.json().message).toBe('Email ou mot de passe incorrect');
  });

  it('protège les routes', async () => {
    expect((await t.app.inject({ url: '/api/contacts' })).statusCode).toBe(401);
  });
});

describe('fiches et conversations', () => {
  it('isole les données de chaque entreprise', async () => {
    const a = await signup(t.app, 'a@test.cm');
    const b = await signup(t.app, 'b@test.cm');
    const created = await t.app.inject({
      method: 'POST',
      url: '/api/contacts',
      headers: { cookie: a.cookie },
      payload: { name: 'M. Kamga', phone: '677112233' },
    });
    expect(created.statusCode).toBe(201);
    const id = created.json().id;
    expect((await t.app.inject({ url: `/api/contacts/${id}`, headers: { cookie: b.cookie } })).statusCode).toBe(404);
    expect((await t.app.inject({ url: '/api/contacts', headers: { cookie: b.cookie } })).json()).toHaveLength(0);
  });

  it('suit un client du devis à la relance', async () => {
    const { cookie } = await signup(t.app, 'flow@test.cm');
    const headers = { cookie };
    const c = (
      await t.app.inject({ method: 'POST', url: '/api/contacts', headers, payload: { name: 'Mme Essomba', phone: '6 99 00 00 01' } })
    ).json();
    expect(c.phone).toBe('237699000001');

    await t.app.inject({
      method: 'POST',
      url: `/api/contacts/${c.id}/messages`,
      headers,
      payload: { body: 'Bonjour Madame, le devis total est de 384 000 F.' },
    });
    let fiche = (await t.app.inject({ url: `/api/contacts/${c.id}`, headers })).json();
    expect(fiche.contact.quoteAmount).toBe(384_000);
    expect(fiche.contact.stage).toBe('devis');
    expect(fiche.contact.wake.due).toBe(false);
    expect(t.gateway.sent.at(-1)?.phone).toBe('237699000001');

    // Cinq jours plus tard, la relance est due et un message est proposé.
    t.clock.now = new Date(2027, 0, 11, 9, 0);
    const today = (await t.app.inject({ url: '/api/today', headers })).json();
    expect(today.map((x: { id: string }) => x.id)).toContain(c.id);
    expect(today[0].suggestion).toMatch(/384\u00a0000\u00a0F/);

    const sent = (await t.app.inject({ method: 'POST', url: `/api/contacts/${c.id}/follow-up`, headers, payload: {} })).json();
    expect(sent.message.author).toBe('relance');
    expect(sent.contact.wake.due).toBe(false);
    fiche = (await t.app.inject({ url: `/api/contacts/${c.id}`, headers })).json();
    expect(fiche.messages).toHaveLength(2);
    t.clock.now = new Date(2027, 0, 6, 9, 0);
  });

  it('valide les données reçues', async () => {
    const { cookie } = await signup(t.app, 'valid@test.cm');
    const res = await t.app.inject({ method: 'POST', url: '/api/contacts', headers: { cookie }, payload: { name: 'X', phone: 'abc' } });
    expect(res.statusCode).toBe(400);
  });
});

describe('paiement', () => {
  it('note un paiement attendu puis reçu, sans rien envoyer au client', async () => {
    const { cookie } = await signup(t.app, 'pay@test.cm');
    const headers = { cookie };
    const c = (await t.app.inject({ method: 'POST', url: '/api/contacts', headers, payload: { name: 'Mme Abena', phone: '697887766' } })).json();
    const sentBefore = t.gateway.sent.length;
    const expected = (
      await t.app.inject({
        method: 'POST',
        url: `/api/contacts/${c.id}/payment-expected`,
        headers,
        payload: { amount: 95_000, dueDate: '2027-01-10' },
      })
    ).json();
    expect(expected).toMatchObject({ stage: 'gagne', paymentDue: { amount: 95_000, dueDate: '2027-01-10', status: 'en_attente' } });
    const paid = (
      await t.app.inject({ method: 'POST', url: `/api/contacts/${c.id}/paid`, headers, payload: { amount: 95_000, method: 'om' } })
    ).json();
    expect(paid).toMatchObject({ stage: 'client', paymentDue: null });
    const [payment] = (await t.app.inject({ url: '/api/payments', headers })).json();
    expect(payment).toMatchObject({ amount: 95_000, method: 'om' });
    expect(t.gateway.sent.length).toBe(sentBefore);
    expect((await t.app.inject({ url: '/pay/KOLA-ABC' })).statusCode).toBe(404);
  });

  it('refuse un moyen de paiement inconnu', async () => {
    const { cookie } = await signup(t.app, 'pay2@test.cm');
    const c = (await t.app.inject({ method: 'POST', url: '/api/contacts', headers: { cookie }, payload: { phone: '697887700' } })).json();
    const res = await t.app.inject({
      method: 'POST',
      url: `/api/contacts/${c.id}/paid`,
      headers: { cookie },
      payload: { amount: 1000, method: 'paypal' },
    });
    expect(res.statusCode).toBe(400);
  });
});
